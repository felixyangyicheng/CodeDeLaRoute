using System.Net.Http.Json;
using System.Text.Json;
using CodeDeLaRoute.Models;
using CodeDeLaRoute.Services;

namespace CodeDeLaRoute.Tests;

/// <summary>QuestionService 对真实 wwwroot/data/*.json 题库的加载、组卷与数据完整性测试。</summary>
public class QuestionServiceTests
{
    private static QuestionService CreateService()
    {
        var http = new HttpClient(new DataFileHandler()) { BaseAddress = new Uri("http://localhost/") };
        return new QuestionService(http, new QuestionVariantService());
    }

    [Fact]
    public async Task Auto_and_moto_banks_load_expected_sizes()
    {
        var svc = CreateService();
        var auto = await svc.GetAllQuestionsAsync("auto");
        var moto = await svc.GetAllQuestionsAsync("moto");

        // 基础+补充题库展开变体后：Auto 160 基础 → ≥160，Moto 130 基础 → ≥130
        Assert.True(auto.Count >= 160, $"auto 池过小: {auto.Count}");
        Assert.True(moto.Count >= 130, $"moto 池过小: {moto.Count}");
    }

    [Fact]
    public async Task ExpandedPool_and_termes_counts_are_cached()
    {
        var svc = CreateService();
        var first = await svc.GetAllQuestionsAsync("auto");
        var second = await svc.GetAllQuestionsAsync("auto");
        Assert.Same(first, second); // 只读共享缓存，避免每次切页重新展开变体

        var t1 = await svc.GetAvailableTermesAsync("auto");
        var t2 = await svc.GetAvailableTermesAsync("auto");
        Assert.Equal(t1.Select(x => x.Count), t2.Select(x => x.Count));
    }

    [Fact]
    public void Question_Termes_is_lazy_cached()
    {
        var q = new Question
        {
            Text = "vitesse maximale ?",
            Options = new List<string> { "50 km/h" },
            Explanation = "limitation de vitesse",
            Category = "Vitesse"
        };
        Assert.Same(q.Termes, q.Termes); // 同一列表实例：不再每次重新扫描 30 个术语
    }

    [Fact]
    public async Task All_json_questions_are_wellformed()
    {
        var http = new HttpClient(new DataFileHandler()) { BaseAddress = new Uri("http://localhost/") };
        var validCodes = EtgThemes.All.Select(t => t.Code).ToHashSet();
        var jsonOptions = new JsonSerializerOptions { PropertyNameCaseInsensitive = true };

        foreach (var file in new[]
        {
            "data/questions.json", "data/questions_auto_supplement.json",
            "data/questions_moto.json", "data/questions_moto_supplement.json"
        })
        {
            var questions = await http.GetFromJsonAsync<List<Question>>(file, jsonOptions) ?? new List<Question>();
            Assert.True(questions.Count > 0, $"题库 {file} 为空");

            var ids = questions.Select(q => q.Id).ToHashSet();
            Assert.Equal(questions.Count, ids.Count); // 同一文件内 Id 不得重复

            foreach (var q in questions)
            {
                Assert.False(string.IsNullOrWhiteSpace(q.Text), $"{file} 题目 {q.Id} 缺少题干");
                Assert.True(q.Options.Count >= 2, $"{file} 题目 {q.Id} 选项太少");
                Assert.NotEmpty(q.CorrectAnswerIndices);
                Assert.All(q.CorrectAnswerIndices, idx => Assert.InRange(idx, 0, q.Options.Count - 1));
                Assert.False(string.IsNullOrWhiteSpace(q.Explanation), $"{file} 题目 {q.Id} 缺少解析");
                Assert.Contains(q.ThemeCode, validCodes);
            }
        }
    }

    [Fact]
    public async Task Exam_quiz_returns_40_questions_within_official_themes()
    {
        var svc = CreateService();
        var exam = await svc.GetExamQuizAsync("auto");

        Assert.Equal(40, exam.Count);
        var validCodes = EtgThemes.All.Select(t => t.Code).ToHashSet();
        Assert.All(exam, q => Assert.Contains(q.ThemeCode, validCodes));
    }

    [Fact]
    public async Task Random_quiz_respects_count_and_category_filter()
    {
        var svc = CreateService();
        var categories = await svc.GetCategoriesAsync("auto");
        Assert.NotEmpty(categories);

        var quiz = await svc.GetRandomQuizAsync(10, null, "auto");
        Assert.Equal(10, quiz.Count);

        var cat = categories.First();
        var filtered = await svc.GetRandomQuizAsync(10, cat, "auto");
        Assert.All(filtered, q => Assert.Equal(cat, q.Category));
    }

    [Fact]
    public async Task Terme_quiz_only_returns_questions_matching_selected_termes()
    {
        var svc = CreateService();
        var termes = await svc.GetAvailableTermesAsync("auto");
        Assert.NotEmpty(termes);

        var fastest = termes.First(t => t.Code == "vitesse");
        Assert.True(fastest.Count > 0);

        var quiz = await svc.GetMultiTermeQuizAsync(5, new List<string> { "vitesse" }, "auto");
        Assert.All(quiz, q => Assert.Contains("vitesse", q.Termes));
    }
}
