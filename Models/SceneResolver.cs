using System.Text.RegularExpressions;

namespace CodeDeLaRoute.Models;

/// <summary>
/// 题目 → Three.js 3D 场景映射。返回 null 表示该题没有对应的可视化的场景。
/// 场景类型必须与 wwwroot/js/three-scenes.js 中的注册表一致。
/// </summary>
public static class SceneResolver
{
    /// <summary>合法速度标志值（用于从选项/题干中提取限速数字）。</summary>
    private static readonly int[] KnownLimits = { 12, 20, 30, 40, 50, 70, 80, 90, 110, 130 };

    private static readonly Regex NumberRx = new(@"\d+", RegexOptions.Compiled);

    /// <summary>为题目解析 3D 场景规格；无匹配场景返回 null。</summary>
    public static SceneSpec? Resolve(Question q)
    {
        var text = $"{q.Text} {string.Join(" ", q.Options)} {q.Explanation}".ToLowerInvariant();
        var termes = q.Termes;

        bool HasTerm(params string[] codes) => codes.Any(c => termes.Contains(c));
        bool Has(params string[] words) => words.Any(w => text.Contains(w));

        // 1. 摩托车横向超车 / interfile
        if (q.Category == "Circulation interfile" || HasTerm("interfile"))
            return new SceneSpec("interfile");

        // 2. 环岛优先于一般路口
        if (Has("rond-point", "rond point", "giratoire"))
            return new SceneSpec("roundabout");

        // 3. 交通信号灯
        if (HasTerm("feux-tricol") || Has("feu tricolore", "feux tricolores", "feu rouge", "feu vert", "feu orange"))
            return new SceneSpec("trafficlight");

        // 4. 优先权 / 交叉 / 超车 → 路口动画（STOP 或 cédez）
        if (q.Category is "Priorité" or "Croisement et Dépassement"
            || HasTerm("priorite") || Has("cédez", "cdez", "stop", "priorité à droite"))
        {
            var sign = Has("panneau stop", "signal stop", "arrêt obligatoire", "marquer un stop", "s'arrêter") ? "stop" : "yield";
            return new SceneSpec("intersection", new Dictionary<string, object?> { ["sign"] = sign });
        }

        // 5. 天气 / 隧道 / 高速：先于通用速度规则（含 "vitesse" 术语的高速题应走专用场景）
        if (q.Category is "Conditions Météo" or "Conditions météo moto")
        {
            var atm = Has("nuit", "obscurité") ? "night" : "rain";
            return new SceneSpec("road", new Dictionary<string, object?> { ["atmosphere"] = atm });
        }
        if (q.Category == "Tunnels et Autoroutes")
        {
            if (Has("autoroute"))
                return new SceneSpec("speed", new Dictionary<string, object?> { ["limit"] = 130 });
            return new SceneSpec("road", new Dictionary<string, object?> { ["atmosphere"] = "night" });
        }

        // 6. 速度 / 限速
        if (q.Category == "Vitesse" || HasTerm("vitesse"))
        {
            var limit = ExtractSpeedLimit(q);
            return new SceneSpec("speed", limit is null ? null : new Dictionary<string, object?> { ["limit"] = limit });
        }

        // 7. 行人 / 自行车 → 人行横道动画
        if (q.Category == "Piétons et Cyclistes" || HasTerm("pietons", "cyclistes") || Has("passage piéton", "piéton"))
            return new SceneSpec("pedestrian");

        // 8. 标志类题目：能落到具体场景就落，否则给带限速牌的街景
        if (q.Category is "Signalisation" or "Signalisation temporaire")
        {
            var limit = ExtractSpeedLimit(q);
            return new SceneSpec("road", limit is null ? null : new Dictionary<string, object?> { ["limit"] = limit });
        }

        // 装备 / 机械 / 证件等抽象主题：不做 3D
        return null;
    }

    /// <summary>从题干与选项中提取限速数值（仅接受标志上的典型值）。</summary>
    public static int? ExtractSpeedLimit(Question q)
    {
        foreach (var candidate in new[] { q.Text }.Concat(q.Options).Concat(new[] { q.Explanation }))
        {
            foreach (Match m in NumberRx.Matches(candidate ?? string.Empty))
            {
                if (int.TryParse(m.Value, out var v) && KnownLimits.Contains(v)
                    && (candidate!.Contains("km/h") || candidate.Contains("vitesse") || candidate.Contains("limitation")))
                    return v;
            }
        }
        return null;
    }
}

/// <summary>
/// 场景规格：场景类型 + 可选参数（limit / sign / atmosphere），由 JS 引擎解释。
/// </summary>
/// <param name="Type">场景类型：road / speed / intersection / roundabout / trafficlight / pedestrian / interfile。</param>
/// <param name="Options">场景参数，直接序列化传给 three-scenes.js。</param>
public sealed record SceneSpec(string Type, Dictionary<string, object?>? Options = null)
{
    /// <summary>面板标题的法语说明。</summary>
    public string Label => Type switch
    {
        "road" => "Scène urbaine animée",
        "speed" => "Panneau de limitation de vitesse",
        "intersection" => "Carrefour et priorité",
        "roundabout" => "Rond-point",
        "trafficlight" => "Feux tricolores",
        "pedestrian" => "Passage piéton",
        "interfile" => "Circulation inter-files (moto)",
        _ => "Simulation 3D"
    };
}
