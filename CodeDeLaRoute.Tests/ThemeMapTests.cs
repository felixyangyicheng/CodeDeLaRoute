using CodeDeLaRoute.Models;

namespace CodeDeLaRoute.Tests;

/// <summary>分类 → ETG 官方主题映射与 EtgThemes 常量的一致性测试。</summary>
public class ThemeMapTests
{
    [Theory]
    [InlineData("Alcool et Stupéfiants", "L")]
    [InlineData("Distractions et Fatigue", "L")]
    [InlineData("Permis à Points", "L")]
    [InlineData("Piétons et Cyclistes", "C")]
    [InlineData("Priorité", "C")]
    [InlineData("Circulation interfile", "C")]
    [InlineData("Signalisation", "R")]
    [InlineData("Signalisation temporaire", "R")]
    [InlineData("Vitesse", "R")]
    [InlineData("Passages à niveau", "R")]
    [InlineData("Mécanique", "M")]
    [InlineData("Éclairage", "M")]
    [InlineData("Conditions Météo", "D")]
    [InlineData("Tunnels et Autoroutes", "D")]
    [InlineData("Stationnement", "P")]
    [InlineData("Chargement et bagages", "P")]
    [InlineData("Documents et Assurance", "N")]
    [InlineData("Environnement", "E")]
    [InlineData("Sécurité", "S")]
    [InlineData("Équipement", "S")]
    [InlineData("Premiers Secours", "U")]
    [InlineData("Inconnue / au hasard", "R")] // 未分类回落到 R
    public void Category_maps_to_official_theme(string category, string expectedCode)
    {
        var q = new Question { Category = category };
        Assert.Equal(expectedCode, q.ThemeCode);
    }

    [Fact]
    public void EtgThemes_quotas_sum_to_official_total()
    {
        Assert.Equal(40, EtgThemes.All.Sum(t => t.Count));
        Assert.Equal(EtgThemes.TotalQuestions, EtgThemes.All.Sum(t => t.Count));
    }

    [Fact]
    public void EtgThemes_codes_are_unique_and_known()
    {
        Assert.Equal(EtgThemes.All.Count, EtgThemes.All.Select(t => t.Code).Distinct().Count());
        Assert.All(EtgThemes.All, t => Assert.Equal(1, t.Code.Length));
        Assert.Equal("Le conducteur", EtgThemes.GetName("L"));
        Assert.Equal("ZZ", EtgThemes.GetName("ZZ")); // 未知代码原样返回
    }

    [Fact]
    public void Every_theme_code_is_reachable_from_a_category()
    {
        var question = new Question();
        // 反射式冒烟：10 个主题代码都必须出现在 MapToThemeCode 的可达结果中
        var categories = new[]
        {
            "Alcool et Stupéfiants", "Piétons et Cyclistes", "Signalisation", "Mécanique",
            "Conditions Météo", "Stationnement", "Documents et Assurance", "Environnement",
            "Sécurité", "Premiers Secours"
        };
        var codes = categories.Select(c => new Question { Category = c }.ThemeCode).ToHashSet();
        Assert.All(EtgThemes.All, t => Assert.Contains(t.Code, codes));
        Assert.NotEmpty(question.ThemeCode);
    }
}
