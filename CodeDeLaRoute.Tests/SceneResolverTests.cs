using CodeDeLaRoute.Models;

namespace CodeDeLaRoute.Tests;

/// <summary>题目 → 3D 场景映射规则测试（与 three-scenes.js 注册表对应）。</summary>
public class SceneResolverTests
{
    private static Question Q(string category, string text, string[]? options = null, string explanation = "")
        => new()
        {
            Id = 1,
            Category = category,
            Text = text,
            Options = options?.ToList() ?? new List<string> { "A", "B" },
            CorrectAnswerIndices = new List<int> { 0 },
            Explanation = explanation
        };

    [Fact]
    public void Interfile_category_maps_to_interfile_scene()
    {
        var spec = SceneResolver.Resolve(Q("Circulation interfile", "Puis-je remonter la file en moto ?"));
        Assert.NotNull(spec);
        Assert.Equal("interfile", spec!.Type);
    }

    [Fact]
    public void Roundabout_wins_over_generic_intersection()
    {
        var spec = SceneResolver.Resolve(Q("Priorité", "Que doit faire le véhicule qui arrive au rond-point ?"));
        Assert.Equal("roundabout", spec!.Type);
    }

    [Fact]
    public void Traffic_light_keywords_map_to_trafficlight()
    {
        var spec = SceneResolver.Resolve(Q("Signalisation", "Le feu tricolore est orange, que faire ?"));
        Assert.Equal("trafficlight", spec!.Type);
    }

    [Fact]
    public void Stop_keywords_produce_stop_sign_option()
    {
        var spec = SceneResolver.Resolve(Q("Priorité", "Vous devez marquer un arrêt obligatoire au panneau stop."));
        Assert.Equal("intersection", spec!.Type);
        Assert.Equal("stop", spec.Options!["sign"]);
    }

    [Fact]
    public void Priority_default_to_yield_sign()
    {
        var spec = SceneResolver.Resolve(Q("Priorité", "Qui est prioritaire ici ?"));
        Assert.Equal("intersection", spec!.Type);
        Assert.Equal("yield", spec.Options!["sign"]);
    }

    [Fact]
    public void Speed_questions_extract_limit_from_options()
    {
        var spec = SceneResolver.Resolve(Q("Vitesse", "Quelle est la vitesse maximale sous la pluie ?",
            new[] { "50 km/h", "80 km/h", "130 km/h" }));
        Assert.Equal("speed", spec!.Type);
        Assert.Equal(50, spec.Options!["limit"]);
    }

    [Fact]
    public void Speed_without_number_has_no_limit_option()
    {
        var spec = SceneResolver.Resolve(Q("Vitesse", "Comment adapter votre vitesse en montagne ?"));
        Assert.Equal("speed", spec!.Type);
        Assert.Null(spec.Options);
    }

    [Fact]
    public void Pedestrian_questions_map_to_crosswalk_scene()
    {
        var spec = SceneResolver.Resolve(Q("Piétons et Cyclistes", "Un piéton s'engage sur le passage piéton."));
        Assert.Equal("pedestrian", spec!.Type);
    }

    [Fact]
    public void Weather_maps_to_atmosphere_variant()
    {
        var rain = SceneResolver.Resolve(Q("Conditions Météo", "Que faire sur chaussée mouillée par la pluie ?"));
        Assert.Equal("road", rain!.Type);
        Assert.Equal("rain", rain.Options!["atmosphere"]);

        var night = SceneResolver.Resolve(Q("Conditions Météo", "Conduire de nuit par obscurité totale."));
        Assert.Equal("night", night!.Options!["atmosphere"]);
    }

    [Fact]
    public void Autoroute_maps_to_speed_130()
    {
        var spec = SceneResolver.Resolve(Q("Tunnels et Autoroutes", "Vitesse maximale sur autoroute par temps sec ?"));
        Assert.Equal("speed", spec!.Type);
        Assert.Equal(130, spec.Options!["limit"]);
    }

    [Fact]
    public void Abstract_categories_return_no_scene()
    {
        Assert.Null(SceneResolver.Resolve(Q("Équipement", "Quel casque est obligatoire ?")));
        Assert.Null(SceneResolver.Resolve(Q("Mécanique", "Quand vérifier la pression des pneus ?")));
        Assert.Null(SceneResolver.Resolve(Q("Documents et Assurance", "Quel document faut-il avoir ?")));
    }

    [Fact]
    public void Every_spec_has_a_french_label()
    {
        var spec = new SceneSpec("roundabout");
        Assert.False(string.IsNullOrWhiteSpace(spec.Label));
        Assert.Equal("Rond-point", spec.Label);
        Assert.Equal("Simulation 3D", new SceneSpec("inconnu").Label);
    }

    [Fact]
    public void ExtractSpeedLimit_ignores_non_speed_numbers()
    {
        // 数字不属于限速值且上下文无速度关键词 → null
        var q = Q("Vitesse", "Combien de points a le permis ?", new[] { "12 points", "6 points" }, "Le permis compte 12 points.");
        Assert.Null(SceneResolver.ExtractSpeedLimit(q));
    }
}
