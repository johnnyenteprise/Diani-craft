namespace Loopcraft.Web.Models;

/// <summary>
/// Compact grid payload serialized into <see cref="Pattern.PatternDataJson"/>.
/// </summary>
public sealed class PatternDocumentJson
{
    public int SchemaVersion { get; set; } = 1;
    public List<PaletteColorJson> Palette { get; set; } = new();
    public List<string> Stitches { get; set; } = new();

    /// <summary>Row-major top-to-bottom palette indices (length == Width * Height).</summary>
    public int[] ColorGrid { get; set; } = Array.Empty<int>();

    /// <summary>Row-major top-to-bottom stitch indices (length == Width * Height).</summary>
    public int[] StitchGrid { get; set; } = Array.Empty<int>();
}

public sealed class PaletteColorJson
{
    public int Index { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Hex { get; set; } = "#FFFFFF";
    public string Symbol { get; set; } = " ";
}
