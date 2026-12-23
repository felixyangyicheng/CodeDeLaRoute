using Microsoft.AspNetCore.Components.Web;
using Microsoft.AspNetCore.Components.WebAssembly.Hosting;
using CodeDeLaRoute;
using CodeDeLaRoute.Services;
using MudBlazor.Services;

var builder = WebAssemblyHostBuilder.CreateDefault(args);
builder.RootComponents.Add<App>("#app");
builder.RootComponents.Add<HeadOutlet>("head::after");

// QuickGrid 组延迟加载：csproj BlazorWebAssemblyLazyLoad 标记 + Statistics 页
// LazyAssemblyLoader.LoadAssembliesAsync 按需拉取（该服务由 WebAssemblyHostBuilder 自动注册）。

builder.Services.AddScoped(sp => new HttpClient { BaseAddress = new Uri(builder.HostEnvironment.BaseAddress) });
builder.Services.AddSingleton<QuestionVariantService>();
builder.Services.AddScoped<QuestionService>();
builder.Services.AddSingleton<StatisticsService>();
builder.Services.AddMudServices();

await builder.Build().RunAsync();
