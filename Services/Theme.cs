using System.Reflection;
using MudBlazor;

namespace CodeDeLaRoute.Services;

/// <summary>应用元信息：版本号从 csproj &lt;Version&gt;/&lt;InformationalVersion&gt; 编译进程序集，
/// 运行时读出自定义特性 —— 单一事实来源（历史上 AppBar 徽章曾停在过时的 v1.0）。</summary>
public static class AppInfo
{
    public static string Version { get; } =
        typeof(AppInfo).Assembly
            .GetCustomAttribute<System.Reflection.AssemblyInformationalVersionAttribute>()?
            .InformationalVersion?.Split('+')[0] ?? "dev";
}

/// <summary>
/// 应用主题（全局单例）：亮/暗双调色板，由 MainLayout 的 MudThemeProvider 绑定
/// IsDarkMode 开关整体切换；用户偏好持久化在 localStorage('cdlr_theme')，
/// 首次访问跟随系统 prefers-color-scheme。
/// 此前 MudTheme 在 App.razor 里硬编码 IsDarkMode="true"，PaletteLight 从未生效。
/// </summary>
public static class AppTheme
{
    /// <summary>localStorage 中的主题偏好键（index.html 的启动脚本也读它，避免加载屏闪白/闪黑）。</summary>
    public const string PrefsKey = "cdlr_theme";

    public static readonly MudTheme Current = new()
    {
        PaletteLight = new PaletteLight()
        {
            Primary = "#6366f1",
            Secondary = "#f59e0b",
            Success = "#10b981",
            Error = "#ef4444",
            Info = "#6366f1",
            Warning = "#f59e0b",
            // 与暗色版同一套品牌渐变，但底色换成 slate-50/白，保证正文对比度
            Background = "#f8fafc",
            Surface = "#ffffff",
            AppbarBackground = "#ffffff",
            DrawerBackground = "#eef2ff",
            TextPrimary = "#0f172a",
            TextSecondary = "#64748b",
            Divider = "#e2e8f0",
        },
        PaletteDark = new PaletteDark()
        {
            Primary = "#818cf8",
            Secondary = "#fbbf24",
            Success = "#34d399",
            Error = "#f87171",
            Info = "#818cf8",
            Warning = "#fbbf24",
            Background = "#0f172a",
            Surface = "#1e293b",
            DrawerBackground = "#1a1145",
            AppbarBackground = "#162033",
            TextPrimary = "#f1f5f9",
            TextSecondary = "#94a3b8",
        },
        Typography = new Typography()
        {
            Default = new DefaultTypography()
            {
                FontFamily = new[] { "Inter", "Roboto", "Helvetica", "Arial", "sans-serif" }
            }
        }
    };
}
