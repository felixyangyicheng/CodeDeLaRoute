using System.Net;
using System.Text;
using Microsoft.JSInterop;

namespace CodeDeLaRoute.Tests;

/// <summary>
/// 从测试输出目录 data/ 下读取真实题库 JSON 文件的 HttpClient 消息处理器。
/// </summary>
public class DataFileHandler : HttpMessageHandler
{
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        var fileName = request.RequestUri!.Segments.Last();
        var path = Path.Combine(AppContext.BaseDirectory, "data", fileName);
        if (!File.Exists(path))
            return new HttpResponseMessage(HttpStatusCode.NotFound);

        var json = await File.ReadAllTextAsync(path, Encoding.UTF8, cancellationToken);
        return new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(json, Encoding.UTF8, "application/json")
        };
    }
}

/// <summary>
/// 内存字典实现的 IJSRuntime 替身，支持 localStorage.getItem/setItem/removeItem。
/// </summary>
public class FakeJsRuntime : IJSRuntime
{
    public Dictionary<string, string> Store { get; } = new();

    public ValueTask<TValue> InvokeAsync<TValue>(string identifier, object?[]? args)
        => InvokeAsync<TValue>(identifier, CancellationToken.None, args);

    public ValueTask<TValue> InvokeAsync<TValue>(string identifier, CancellationToken cancellationToken, object?[]? args)
    {
        var key = args is { Length: > 0 } ? args[0] as string : null;
        object? result = null;

        switch (identifier)
        {
            case "localStorage.getItem":
                if (key != null && Store.TryGetValue(key, out var value))
                    result = value;
                break;
            case "localStorage.setItem":
                if (key != null && args!.Length > 1 && args[1] is string json)
                    Store[key] = json;
                break;
            case "localStorage.removeItem":
                if (key != null)
                    Store.Remove(key);
                break;
        }

        return new ValueTask<TValue>((TValue)result!);
    }
}
