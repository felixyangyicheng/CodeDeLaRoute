using CodeDeLaRoute.Models;
using CodeDeLaRoute.Services;

namespace CodeDeLaRoute.Tests;

/// <summary>StatisticsService 的历史持久化（内存 localStorage 替身）与统计计算测试。</summary>
public class StatisticsServiceTests
{
    private static QuizResult MakeResult(int total, int correct) => new()
    {
        TotalQuestions = total,
        CorrectAnswers = correct,
        WrongAnswers = total - correct,
        Details = new List<QuestionResult>(),
        Duration = TimeSpan.FromMinutes(5)
    };

    [Fact]
    public async Task Empty_history_returns_zeroed_stats()
    {
        var svc = new StatisticsService(new FakeJsRuntime());
        var stats = await svc.GetGlobalStatsAsync();

        Assert.Equal(0, stats.TotalQuizzes);
        Assert.Equal(0, stats.GlobalAccuracy);
        Assert.Empty(stats.CategoryStats);
    }

    [Fact]
    public async Task Save_and_read_history_roundtrip()
    {
        var js = new FakeJsRuntime();
        var svc = new StatisticsService(js);

        await svc.SaveResultAsync(MakeResult(10, 8), "Vitesse", 10);
        var history = await svc.GetHistoryAsync();

        Assert.Single(history);
        Assert.Equal("Vitesse", history[0].Category);
        Assert.Equal(80, history[0].Score, 1);
    }

    [Fact]
    public async Task Global_stats_aggregate_correctly()
    {
        var svc = new StatisticsService(new FakeJsRuntime());
        await svc.SaveResultAsync(MakeResult(10, 3), "Vitesse", 10);
        await svc.SaveResultAsync(MakeResult(10, 7), "Vitesse", 10);
        await svc.SaveResultAsync(MakeResult(20, 19), "Priorité", 20);

        var stats = await svc.GetGlobalStatsAsync();

        Assert.Equal(3, stats.TotalQuizzes);
        Assert.Equal(40, stats.TotalQuestionsAnswered);
        Assert.Equal(29, stats.TotalCorrectAnswers);
        Assert.Equal((30 + 70 + 95) / 3.0, stats.AverageScore, 1);
        Assert.Equal(95, stats.BestScore, 1);
        Assert.Equal(30, stats.WorstScore, 1);
        Assert.Equal("Priorité", stats.BestCategory);
        Assert.Equal(2, stats.CategoryStats.Count);
        Assert.Equal("Priorité", stats.CategoryStats[0].Category); // 按平均分降序
        Assert.Equal(29.0 / 40 * 100, stats.GlobalAccuracy, 1);
    }

    [Fact]
    public async Task History_is_capped_at_100_entries()
    {
        var svc = new StatisticsService(new FakeJsRuntime());
        for (int i = 0; i < 105; i++)
            await svc.SaveResultAsync(MakeResult(10, i % 11), "Signalisation", 10);

        var history = await svc.GetHistoryAsync();
        Assert.Equal(100, history.Count);
    }

    [Fact]
    public async Task ClearHistory_empties_storage()
    {
        var js = new FakeJsRuntime();
        var svc = new StatisticsService(js);
        await svc.SaveResultAsync(MakeResult(10, 9), null, 10);
        Assert.Single(await svc.GetHistoryAsync());

        await svc.ClearHistoryAsync();
        Assert.Empty(await svc.GetHistoryAsync());
    }
}
