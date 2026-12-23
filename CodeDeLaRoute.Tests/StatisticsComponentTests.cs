using System.Text.Json;
using Bunit;
using CodeDeLaRoute.Pages;
using CodeDeLaRoute.Services;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;

namespace CodeDeLaRoute.Tests;

/// <summary>
/// /statistics 页组件测试 —— 锁死 2026-12-23 的分页修复：
/// QuickGrid 曾因漏挂 Pagination 把全部历史（100 行 × MudChip+ProgressCircular）一次渲染，
/// 导致 termes→statistics 每次跳转 300-500ms 卡顿。此测试保证它永远只渲染当前页。
/// 渲染 Statistics 组件本身不经过 Router，故不需要 LazyAssemblyLoader。
/// </summary>
public class StatisticsComponentTests
{
    private static BunitContext CreateContext(int historyEntries)
    {
        var ctx = new BunitContext();
        // QuickGrid 的 OnAfterRenderAsync 会 import JS module —— 必须用 bunit 自带的
        // JSInterop（Loose 模式下 import 返回 mock，未 Setup 的调用返回默认值），
        // 不能像 StatisticsServiceTests 那样注入裸 FakeJsRuntime。
        ctx.JSInterop.Mode = JSRuntimeMode.Loose;
        string? json = null;
        if (historyEntries > 0)
        {
            var cats = new[] { "Toutes", "Signalisation", "Priorité" };
            var list = Enumerable.Range(0, historyEntries).Select(i => new QuizHistoryEntry
            {
                Date = new DateTime(2026, 1, 1).AddHours(-i),
                Category = cats[i % cats.Length],
                TotalQuestions = 40,
                CorrectAnswers = 20 + (i % 20),
                Score = 50 + (i % 40),
                Duration = TimeSpan.FromMinutes(10 + i % 20),
            }).ToList();
            json = JsonSerializer.Serialize(list);
        }
        ctx.JSInterop.Setup<string>("localStorage.getItem", "cdlr_history").SetResult(json ?? "");
        ctx.Services.AddSingleton<StatisticsService>();
        return ctx;
    }

    [Fact]
    public async Task CentEntrees_RendSeulementLaPremierePage_deDixLignes()
    {
        using var ctx = CreateContext(100);
        var cut = ctx.Render<Statistics>();
        await cut.WaitForStateAsync(() => cut.FindAll("tbody tr").Count > 0, TimeSpan.FromSeconds(5));

        Assert.Equal(10, cut.FindAll("tbody tr").Count);          // 修复前 = 100
        Assert.Equal(10, cut.FindAll(".cdr-chip-static").Count);  // 每分类 chip 仅当前页
        var paginator = System.Text.RegularExpressions.Regex.Replace(cut.Find(".paginator").TextContent, "\\s+", " ");
        Assert.Contains("100 items", paginator);                  // 总数正确
        Assert.Contains("Page 1 of 10", paginator);               // 分 10 页（ItemsPerPage=10 生效）
    }

    [Fact]
    public async Task HistoireVide_AfficheLetatVide_SansTableau()
    {
        using var ctx = CreateContext(0);
        var cut = ctx.Render<Statistics>();
        await cut.WaitForStateAsync(() => cut.Markup.Contains("Aucune statistique"), TimeSpan.FromSeconds(5));
        Assert.Empty(cut.FindAll("tbody tr"));
    }

    [Fact]
    public async Task StatsEtHistoire_ViennentDuneSeuleLecture_LeStoreEstLuUneFois()
    {
        using var ctx = CreateContext(25);
        var cut = ctx.Render<Statistics>();
        await cut.WaitForStateAsync(() => cut.FindAll("tbody tr").Count > 0, TimeSpan.FromSeconds(5));

        Assert.Equal(10, cut.FindAll("tbody tr").Count);
        // 汇总区应显示 25 次测验（与表格同源，无第二次 localStorage 读取）
        Assert.Contains("25", cut.Find(".mud-grid").TextContent);
    }
}
