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
            // 解析一定包含原题解析正文（语义风险策略会在前面追加 🔀 诚实标注）
            Assert.Contains(baseQ.Explanation, v.Explanation);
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

    [Fact]
    public void NoVariants_flag_exempts_algorithmic_variants()
    {
        // 题目级豁免：JSON 里 "noVariants": true 的题只保留原题（内容安全阀）
        var svc = new QuestionVariantService();
        var baseQ = MakeBase();
        baseQ.NoVariants = true;

        var result = svc.Expand(baseQ, 5);

        Assert.Single(result);
        Assert.Same(baseQ, result[0]);
    }

    [Fact]
    public void NoVariants_flag_still_allows_predefined_variants()
    {
        // 豁免只针对算法策略；作者手工定义的 Variants 照常使用
        var svc = new QuestionVariantService();
        var baseQ = MakeBase();
        baseQ.NoVariants = true;
        baseQ.Variants = new List<Question> { new() { Text = "Variante manuelle" } };

        var result = svc.Expand(baseQ, 5);

        Assert.Equal(2, result.Count);
        Assert.Equal("Variante manuelle", result[1].Text);
    }

    [Fact]
    public void Semantically_risky_variants_carry_honest_explanation_notes()
    {
        // 否定式 / 数值扰动 / 角色互换会破坏“解析 ↔ 正确答案”的对应关系：
        // 这三类变体的解析必须以 🔀 诚实标注开头并保留原文；其余策略沿用原解析。
        var svc = new QuestionVariantService();
        var baseQ = new Question
        {
            Id = 7,
            Text = "Quelle est la vitesse maximale dont vous devez vous assurer ?",
            Category = "Priorité",
            Difficulty = DifficultyLevel.Moyen,
            Options = new List<string> { "50 km/h", "80 km/h", "30 km/h", "90 km/h" },
            CorrectAnswerIndices = new List<int> { 0 },
            Explanation = "En agglomération la limitation est de 50 km/h."
        };

        bool seenNegate = false, seenNumeric = false, seenSwap = false;
        for (int i = 0; i < 200; i++)
        {
            foreach (var v in svc.Expand(baseQ, 5).Skip(1))
            {
                Assert.NotNull(v.Explanation);
                var t = v.Text;
                if (t.Contains("PAS") || t.Contains("INCORRECTE"))
                {
                    seenNegate = true;
                    Assert.StartsWith("🔀", v.Explanation);
                    Assert.Contains(baseQ.Explanation, v.Explanation);
                }
                else if (t.Contains("valeurs modifiées"))
                {
                    seenNumeric = true;
                    Assert.StartsWith("🔀", v.Explanation);
                    Assert.Contains("numérique", v.Explanation);
                }
                else if (t.Contains("l'autre conducteur") || t.Contains("L'autre usager"))
                {
                    seenSwap = true;
                    Assert.StartsWith("🔀", v.Explanation);
                    Assert.Contains("autre point de vue", v.Explanation);
                }
                else
                {
                    // 乱序 / 干扰项替换：语义未变，解析必须就是原解析
                    Assert.Equal(baseQ.Explanation, v.Explanation);
                }
            }
        }
        Assert.True(seenNegate, "negate strategy never triggered in 200 rounds");
        Assert.True(seenNumeric, "numeric strategy never triggered in 200 rounds");
        Assert.True(seenSwap, "swap-role strategy never triggered in 200 rounds");
    }
}
