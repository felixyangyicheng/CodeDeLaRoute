using CodeDeLaRoute.Models;

namespace CodeDeLaRoute.Tests;

/// <summary>术语表提取与分类图标的测试。</summary>
public class GlossaryTests
{
    [Fact]
    public void ExtractTermes_finds_keywords_in_text_explanation_and_category()
    {
        var q = new Question
        {
            Text = "Quelle est la vitesse maximale en agglomération ?",
            Options = new List<string> { "50 km/h", "80 km/h", "130 km/h" },
            Explanation = "En agglomération, la vitesse est limitée à 50 km/h.",
            Category = "Vitesse"
        };

        Assert.Contains("vitesse", q.Termes);
        Assert.Contains("agglo", q.Termes);
    }

    [Fact]
    public void ExtractTermes_returns_empty_for_unmatched_question()
    {
        var q = new Question
        {
            Text = "Blah blah unrelated content",
            Options = new List<string> { "foo", "bar" },
            Explanation = "baz",
            Category = "ZZZ"
        };
        Assert.Empty(q.Termes);
    }

    [Fact]
    public void Glossary_definitions_are_wellformed()
    {
        Assert.Equal(30, TermesGlossaire.All.Count);
        Assert.Equal(TermesGlossaire.All.Count, TermesGlossaire.All.Select(t => t.Code).Distinct().Count());
        Assert.All(TermesGlossaire.All, t =>
        {
            Assert.NotEmpty(t.Keywords);
            Assert.All(t.Keywords, k => Assert.False(string.IsNullOrWhiteSpace(k)));
            Assert.NotNull(TermesGlossaire.Get(t.Code));
        });
        Assert.Null(TermesGlossaire.Get("inexistant"));
    }

    [Theory]
    [InlineData("Signalisation", "🚦")]
    [InlineData("Toutes", "🎲")]
    [InlineData("Catégorie fantôme", "📋")]
    public void CategoryIcons_returns_expected_glyph(string category, string expected)
    {
        Assert.Equal(expected, CategoryIcons.Get(category));
    }
}
