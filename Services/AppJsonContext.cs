using System.Text.Json.Serialization;
using CodeDeLaRoute.Models;

namespace CodeDeLaRoute.Services;

/// <summary>
/// 题库 JSON 的 System.Text.Json **源生成**反序列化上下文。
/// WASM 解释执行下反射式 STJ 明显偏慢（运行时反射 + 元数据缓存分配）；
/// 源生成把契约编译成硬编码 reader，启动时解析 4 个题库文件（~145KB）提速数倍。
/// 前提（已核实）：数据文件键全部 camelCase；难度为字符串枚举名
/// （DifficultyLevel 类型上已有 JsonStringEnumConverter 特性，源生成会遵循）。
/// </summary>
[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(List<Question>))]
[JsonSerializable(typeof(Question))]
public partial class AppJsonContext : JsonSerializerContext
{
}
