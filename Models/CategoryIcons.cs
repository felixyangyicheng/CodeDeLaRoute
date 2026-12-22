namespace CodeDeLaRoute.Models;

/// <summary>
/// 分类图标映射：题库 28 个分类对应的显示图标（全应用单一事实来源）。
/// 原先在 Home / Quiz / Statistics 三个页面各有一份重复实现。
/// </summary>
public static class CategoryIcons
{
    /// <summary>获取分类的显示图标，未知分类返回 📋。</summary>
    public static string Get(string category) => category switch
    {
        "Signalisation" => "🚦",
        "Signalisation temporaire" => "🚧",
        "Priorité" => "⚠️",
        "Vitesse" => "⏱️",
        "Alcool et Stupéfiants" => "🍷",
        "Distractions et Fatigue" => "😴",
        "Stationnement" => "🅿️",
        "Éclairage" => "💡",
        "Sécurité" => "🛡️",
        "Croisement et Dépassement" => "↔️",
        "Circulation interfile" => "🏍️",
        "Environnement" => "🌿",
        "Piétons et Cyclistes" => "🚶",
        "Premiers Secours" => "🏥",
        "Permis à Points" => "📝",
        "Conditions Météo" => "🌧️",
        "Conditions météo moto" => "🌧️",
        "Tunnels et Autoroutes" => "🚇",
        "Passages à niveau" => "🚂",
        "Équipement" => "🪖",
        "Maîtrise" => "🎯",
        "Conduite" => "🏍️",
        "Mécanique" => "🔧",
        "Permis" => "📝",
        "Passager" => "🧑‍🤝‍🧑",
        "Chargement et bagages" => "📦",
        "Assurance et documents" => "📄",
        "Documents et Assurance" => "📄",
        "Toutes" => "🎲",
        _ => "📋"
    };
}
