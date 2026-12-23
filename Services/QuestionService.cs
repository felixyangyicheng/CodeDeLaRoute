using System.Net.Http.Json;
using System.Text.Json;
using CodeDeLaRoute.Models;

namespace CodeDeLaRoute.Services;

/// <summary>
/// 题库服务：负责从 JSON 文件加载 Auto/Moto 题目，缓存到内存，
/// 并通过 QuestionVariantService 将每道基础题扩展为最多 5 道变体题。
///
/// 分片策略（当前规模 = 4 文件 145KB，无需更细）：
///  · 一个车型两个文件（base + supplement），GetQuestionsAsync 并行下载；
///  · 只有被选中的车型才会触发下载（切 Moto 才拉 Moto 题库）。
/// 扩容到官方量级（数千题/车型）时的演进路径：
///  · 按 ETG 主题（L/C/R/M/D/P/N/E/S/U）切成 10 个小文件 + index.json 清单；
///  · 考试模式按主题配额只下载所需主题（GetExamQuizAsync 的组卷单元就是主题）；
///  · 术语/分类筛选同样可只热加载命中分片；_expandedCache 仍按车型聚合，接口不变。
/// 触发阈值建议：单车型 JSON > 1MB（brotli 后 > 300KB）或首包下载时间明显 > WASM 启动时间时再拆。
/// </summary>
public class QuestionService
{
    private readonly HttpClient _http;
    private readonly QuestionVariantService _variantService;
    private readonly Dictionary<string, List<Question>> _cache = new();
    private readonly Random _random = new();
    /// <summary>车辆类型 → 展开变体后的完整题池（只读缓存，组卷方法都用 LINQ 生成新列表）</summary>
    private readonly Dictionary<string, List<Question>> _expandedCache = new();
    /// <summary>车辆类型 → 可用术语及题数（缓存）</summary>
    private readonly Dictionary<string, List<(string Code, string Name, string Icon, int Count)>> _termesCache = new();
    /// <summary>车辆类型 → ETG 主题池（GroupBy 只做一次，供考试组卷复用）</summary>
    private readonly Dictionary<string, Dictionary<string, List<Question>>> _themePoolsCache = new();
    /// <summary>车辆类型 → 分类名列表（去重排序缓存）</summary>
    private readonly Dictionary<string, List<string>> _categoriesCache = new();

    /// <summary>JSON 反序列化选项：属性名不区分大小写</summary>
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    /// <summary>
    /// 构造函数，由 DI 容器注入 HttpClient 和变体服务。
    /// </summary>
    /// <param name="http">用于加载 JSON 的 HttpClient</param>
    /// <param name="variantService">题目变体生成服务</param>
    public QuestionService(HttpClient http, QuestionVariantService variantService)
    {
        _http = http;
        _variantService = variantService;
    }

    /// <summary>
    /// 从 JSON 加载指定车辆类型的基础题目并缓存。
    /// 首次调用时同时加载基础题库和补充题库。
    /// </summary>
    /// <param name="vehicle">车辆类型："auto" 或 "moto"</param>
    /// <returns>该车辆类型的所有基础题目列表</returns>
    private async Task<List<Question>> GetQuestionsAsync(string vehicle = "auto")
    {
        if (_cache.TryGetValue(vehicle, out var cached))
            return cached;

        var baseFile = vehicle == "moto" ? "data/questions_moto.json" : "data/questions.json";
        var suppFile = vehicle == "moto" ? "data/questions_moto_supplement.json" : "data/questions_auto_supplement.json";

        // 两份题库并行下载（此前串行两次 HTTP 往返，冷启动首屏多等一个 RTT）
        var baseTask = _http.GetFromJsonAsync<List<Question>>(baseFile, JsonOptions);
        var suppTask = GetSupplementAsync(suppFile);

        var questions = await baseTask ?? new List<Question>();
        var supplement = await suppTask;
        if (supplement != null)
            questions.AddRange(supplement);

        _cache[vehicle] = questions;
        return questions;
    }

    /// <summary>
    /// 补充题库可选：仅 404 静默跳过；其它失败（5xx/网络/JSON 损坏）记录一次控制台
    /// 警告后降级为主题库继续运行 —— 此前 catch-all 会把网络故障伪装成“文件不存在”，
    /// 用户少了 80 道题却毫无线索。
    /// </summary>
    private async Task<List<Question>?> GetSupplementAsync(string file)
    {
        try
        {
            using var resp = await _http.GetAsync(file);
            if (resp.StatusCode == System.Net.HttpStatusCode.NotFound)
                return null;
            resp.EnsureSuccessStatusCode();
            return await resp.Content.ReadFromJsonAsync<List<Question>>(JsonOptions);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            Console.WriteLine($"[QuestionService] supplément de questions indisponible ({file}) : {ex.Message}");
            return null;
        }
    }

    /// <summary>
    /// 获取（并缓存）指定车型展开变体后的完整题池。此前每个组卷方法都对整个基础题库
    /// 重新 SelectMany(Expand)，切页时造成 10-50 秒级的主线程阻塞。
    /// </summary>
    private async Task<List<Question>> GetExpandedAsync(string vehicle)
    {
        if (_expandedCache.TryGetValue(vehicle, out var cached))
            return cached;

        var baseQuestions = await GetQuestionsAsync(vehicle);
        // 首次展开变体 + 预热 Termes 是纯 CPU 工作。Blazor WASM 是单 JS 线程，
        // Task.Run 无法并行 —— 用分片 + Task.Yield 协作让出事件循环，
        // 保证加载期间页面仍可交互（进度条动画、点击不冻结）。
        var expanded = new List<Question>(baseQuestions.Count * 5);
        for (int i = 0; i < baseQuestions.Count; i++)
        {
            expanded.AddRange(_variantService.Expand(baseQuestions[i], 5));
            if ((i & 7) == 7) await Task.Yield();
        }
        for (int i = 0; i < expanded.Count; i++)
        {
            _ = expanded[i].Termes; // 预热惰性缓存，后续所有页面直接命中
            if ((i & 127) == 127) await Task.Yield();
        }
        _expandedCache[vehicle] = expanded;
        return expanded;
    }

    /// <summary>
    /// 异步获取指定车辆类型的所有分类名称（去重排序）。
    /// </summary>
    /// <param name="vehicle">车辆类型："auto" 或 "moto"</param>
    public async Task<List<string>> GetCategoriesAsync(string vehicle = "auto")
    {
        if (_categoriesCache.TryGetValue(vehicle, out var cached))
            return cached;
        var questions = await GetQuestionsAsync(vehicle);
        var cats = questions.Select(q => q.Category).Distinct().OrderBy(c => c).ToList();
        _categoriesCache[vehicle] = cats;
        return cats;
    }

    /// <summary>
    /// 同步获取分类（仅在缓存已加载后使用，否则返回空列表）。
    /// </summary>
    /// <param name="vehicle">车辆类型："auto" 或 "moto"</param>
    public List<string> GetCategories(string vehicle = "auto")
    {
        if (_categoriesCache.TryGetValue(vehicle, out var cached))
            return cached;
        if (_cache.TryGetValue(vehicle, out var questions))
        {
            var cats = questions.Select(q => q.Category).Distinct().OrderBy(c => c).ToList();
            _categoriesCache[vehicle] = cats;
            return cats;
        }
        return new List<string>();
    }

    /// <summary>
    /// 均匀随机抽取 count 道题（部分 Fisher–Yates，O(n)）。
    /// 取代 OrderBy(_ => random).Take(count)：后者为 1450 题各生成随机键并全排序 O(n log n)，
    /// 只为取前 ≤80 个。结果顺序已是随机洗牌序。
    /// </summary>
    private List<Question> PickRandom(IReadOnlyList<Question> pool, int count)
    {
        int take = Math.Min(count, pool.Count);
        if (take <= 0) return new List<Question>();
        if (take == pool.Count)
        {
            var all = new List<Question>(pool);
            ShuffleInPlace(all);
            return all;
        }
        var idx = new int[pool.Count];
        for (int i = 0; i < idx.Length; i++) idx[i] = i;
        var result = new List<Question>(take);
        for (int k = 0; k < take; k++)
        {
            int j = _random.NextInteger<int>(k, idx.Length);
            (idx[k], idx[j]) = (idx[j], idx[k]);
            result.Add(pool[idx[k]]);
        }
        return result;
    }

    /// <summary>Fisher–Yates 原地洗牌。</summary>
    private void ShuffleInPlace(List<Question> list)
    {
        for (int i = list.Count - 1; i > 0; i--)
        {
            int j = _random.NextInteger<int>(0, i + 1);
            (list[i], list[j]) = (list[j], list[i]);
        }
    }

    /// <summary>
    /// 异步生成随机测验：从基础题库中筛选，经变体服务扩展后随机抽取指定数量。
    /// </summary>
    /// <param name="count">题目数量</param>
    /// <param name="category">可选的分类筛选</param>
    /// <param name="vehicle">车辆类型："auto" 或 "moto"</param>
    public async Task<List<Question>> GetRandomQuizAsync(int count = 10, string? category = null, string vehicle = "auto")
    {
        var pool = await GetExpandedAsync(vehicle);
        var expanded = category != null ? pool.Where(q => q.Category == category).ToList() : pool;
        return PickRandom(expanded, count);
    }

    /// <summary>
    /// 生成术语专项练习：筛选包含指定术语的题目。
    /// </summary>
    /// <param name="count">题目数量</param>
    /// <param name="termeCode">术语代码（如 "vitesse"、"priorite"）</param>
    /// <param name="vehicle">车辆类型："auto" 或 "moto"</param>
    public async Task<List<Question>> GetTermeQuizAsync(int count, string termeCode, string vehicle = "auto")
    {
        var expanded = (await GetExpandedAsync(vehicle))
            .Where(q => q.Termes.Contains(termeCode))
            .ToList();

        return PickRandom(expanded, count);
    }

    /// <summary>
    /// 生成多术语练习：筛选包含任一指定术语的题目。
    /// </summary>
    public async Task<List<Question>> GetMultiTermeQuizAsync(int count, List<string> termeCodes, string vehicle = "auto")
    {
        var codeSet = termeCodes.ToHashSet();
        var expanded = (await GetExpandedAsync(vehicle))
            .Where(q => q.Termes.Any(t => codeSet.Contains(t)))
            .ToList();

        return PickRandom(expanded, count);
    }

    /// <summary>
    /// 获取指定车辆类型可用的所有术语及其题目数量。
    /// </summary>
    public async Task<List<(string Code, string Name, string Icon, int Count)>> GetAvailableTermesAsync(string vehicle = "auto")
    {
        if (_termesCache.TryGetValue(vehicle, out var cached))
            return cached;

        var expanded = await GetExpandedAsync(vehicle);

        // 单趟计数：每题的 Termes（已惰性缓存）只扫一次；旧写法是 30 术语 × 1400 题 = 42 000 次全量扫描
        var counts = new Dictionary<string, int>();
        foreach (var q in expanded)
            foreach (var t in q.Termes)
                counts[t] = counts.TryGetValue(t, out var c) ? c + 1 : 1;

        var result = TermesGlossaire.All
            .Select(t => (t.Code, t.Name, t.Icon, Count: counts.TryGetValue(t.Code, out var c2) ? c2 : 0))
            .Where(t => t.Count > 0)
            .OrderByDescending(t => t.Count)
            .ToList();

        _termesCache[vehicle] = result;
        return result;
    }

    /// <summary>
    /// 生成符合 ETG 官方主题分布的模拟考试（40 题）。
    /// 按官方 10 个主题各自的数量配额，从对应主题中随机抽取。
    /// </summary>
    /// <param name="vehicle">车辆类型："auto" 或 "moto"</param>
    public async Task<List<Question>> GetExamQuizAsync(string vehicle = "auto")
    {
        var pool = await GetExpandedAsync(vehicle);
        if (!_themePoolsCache.TryGetValue(vehicle, out var expanded))
        {
            expanded = pool.GroupBy(q => q.ThemeCode).ToDictionary(g => g.Key, g => g.ToList());
            _themePoolsCache[vehicle] = expanded;
        }

        var result = new List<Question>();
        foreach (var (code, name, quota, icon) in EtgThemes.All)
        {
            if (expanded.TryGetValue(code, out var themePool) && themePool.Count > 0)
            {
                result.AddRange(PickRandom(themePool, quota));
            }
        }

        // Fill remaining up to 40 if some themes lacked questions
        if (result.Count < EtgThemes.TotalQuestions)
        {
            var remaining = EtgThemes.TotalQuestions - result.Count;
            var usedIds = result.Select(q => q.Id).ToHashSet();
            var fillers = pool.Where(q => !usedIds.Contains(q.Id)).ToList();
            result.AddRange(PickRandom(fillers, remaining));
        }

        ShuffleInPlace(result);
        return result;
    }

    /// <summary>
    /// 同步生成随机测验（缓存已加载时使用，否则返回空列表）。
    /// </summary>
    public List<Question> GetRandomQuiz(int count = 10, string? category = null, string vehicle = "auto")
    {
        if (!_cache.TryGetValue(vehicle, out var baseQuestions)) return new();
        var source = category != null
            ? baseQuestions.Where(q => q.Category == category).ToList()
            : baseQuestions;

        var expanded = source.SelectMany(q => _variantService.Expand(q, 5)).ToList();
        return PickRandom(expanded, count);
    }

    /// <summary>
    /// 异步获取所有题目（含变体），用于学习模式。
    /// </summary>
    public async Task<List<Question>> GetAllQuestionsAsync(string vehicle = "auto")
    {
        return await GetExpandedAsync(vehicle);
    }

    /// <summary>
    /// 空闲预热：首页渲染后调用，提前完成该车型的变体展开 + Termes 惰性缓存。
    /// GetExpandedAsync 内部分片让出主线程，预热期间 UI 可正常交互；
    /// 之后用户进测验/学习/术语页就是秒开（一次性成本从首考挪到首页空闲期）。
    /// </summary>
    public Task WarmUpAsync(string vehicle = "auto") => GetExpandedAsync(vehicle);

    /// <summary>
    /// 同步获取所有题目（缓存已加载时使用）。
    /// </summary>
    public List<Question> GetAllQuestions(string vehicle = "auto")
    {
        if (!_cache.TryGetValue(vehicle, out var baseQuestions)) return new();
        return baseQuestions.SelectMany(q => _variantService.Expand(q, 5)).ToList();
    }
}
