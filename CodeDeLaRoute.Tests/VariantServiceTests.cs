using CodeDeLaRoute.Models;
using CodeDeLaRoute.Services;

namespace CodeDeLaRoute.Tests;

/// <summary>QuestionVariantService 的 5 种变体生成策略的行为约束测试。</summary>
public class VariantServiceTests
{
    private static Question MakeBase() => new()
    {
        Id = 42,
        Text = "Que signifie ce panneau ?",
        Category = "Signalisation",
        Difficulty = DifficultyLevel.Moyen,
        Options = new List<string> { "C'est correct", "Stop obligatoire", "Cédez le passage", "Aucune réponse" },
        CorrectAnswerIndices = new List<int> { 1 },
        Explanation = "Le panneau STOP impose l'arrêt."
    };

    [Fact]
    public void Expand_prefers_predefined_variants_when_present()
    {
        var svc = new QuestionVariantService();
        var baseQ = MakeBase();
        baseQ.Variants = new List<Question>
        {
            new() { Text = "Variante A" },
            new() { Text = "Variante B" },
        };

        var result = svc.Expand(baseQ, 5);

        Assert.Equal(3, result.Count);
        Assert.Same(baseQ, result[0]);
        Assert.Equal(new[] { "Variante A", "Variante B" }, result.Skip(1).Select(q => q.Text));
    }

    [Fact]
    public void Expand_respects_total_count_and_keeps_original()
    {
        var svc = new QuestionVariantService();
        for (int i = 0; i < 100; i++)
        {
            var result = svc.Expand(MakeBase(), 5);
            Assert.Contains(result, q => q.Id == 42);
            Assert.InRange(result.Count, 1, 5);
            // 按 (题干, 选项序列) 组合去重
            var keys = result.Select(q => (q.Text, string.Join("\n", q.Options))).ToList();
            Assert.Equal(keys.Count, keys.Distinct().Count());
        }
    }

    [Fact]
    public void Generated_variants_keep_correct_answer_semantics_for_shuffle_strategy()
    {
        // 选项乱序策略：正确索引必须仍指向原来那个正确文本
        var svc = new QuestionVariantService();
        var baseQ = MakeBase();
        var correctText = baseQ.Options[1];
        var baseSorted = baseQ.Options.OrderBy(x => x, StringComparer.Ordinal).ToList();

        var candidates = Enumerable.Range(0, 200)
            .SelectMany(_ => svc.Expand(baseQ, 5))
            .Where(q => q.Id != baseQ.Id && q.Text == baseQ.Text)
            .Where(q => q.Options.OrderBy(x => x, StringComparer.Ordinal).SequenceEqual(baseSorted))
            .ToList();

        Assert.NotEmpty(candidates);
        foreach (var v in candidates)
        {
            Assert.NotEmpty(v.CorrectAnswerIndices);
            Assert.All(v.CorrectAnswerIndices, idx => Assert.Equal(correctText, v.Options[idx]));
        }
    }

    [Fact]
    public void Generated_variants_inherit_category_difficulty_and_explanation()
    {
        var svc = new QuestionVariantService();
        var baseQ = MakeBase();

        var variants = Enumerable.Range(0, 100)
            .SelectMany(_ => svc.Expand(baseQ, 5))
            .Where(q => q.Id != baseQ.Id)
            .ToList();

        Assert.NotEmpty(variants);
        Assert.All(variants, v =>
        {
            Assert.Equal(baseQ.Category, v.Category);
            Assert.Equal(baseQ.Difficulty, v.Difficulty);
            Assert.Equal(baseQ.Explanation, v.Explanation);
            Assert.Equal(baseQ.ImageUrl, v.ImageUrl);
        });
    }

    [Fact]
    public void Numeric_strategy_only_targets_questions_with_numbers()
    {
        // 无数字、无法否定的题：不应产生 "valeurs modifiées" 变体
        var svc = new QuestionVariantService();
        var q = new Question
        {
            Id = 7,
            Text = "Panneau rond bleu sens obligatoire ?",
            Category = "Environnement",
            Options = new List<string> { "Tout droit", "Gauche", "Droite" },
            CorrectAnswerIndices = new List<int> { 0 },
            Explanation = "Sens obligatoire."
        };

        var variants = Enumerable.Range(0, 100).SelectMany(_ => svc.Expand(q, 5));
        Assert.DoesNotContain(variants, v => v.Text.EndsWith("(valeurs modifiées)"));
    }
}
