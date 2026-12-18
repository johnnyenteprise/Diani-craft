using Loopcraft.Web.Models;
using Loopcraft.Web.Models.Dtos;

namespace Loopcraft.Web.Services;

/// <summary>
/// Server-side crochet instruction & yarn summary helper mirroring wwwroot/js/instructions.js.
/// Used to return preview teaser rows for paid marketplace listings without exposing the full grid.
/// </summary>
public static class InstructionFormatter
{
    public static readonly string[] StitchCodes = ["SC", "HDC", "DC", "TR", "CH", "SL", "INC", "DEC"];
    private static readonly double[] YardsPerStitch = [0.022, 0.032, 0.042, 0.056, 0.012, 0.011, 0.044, 0.028];

    public static List<TeaserRowDto> BuildTeaserRows(
        int width,
        int height,
        string workingDirection,
        PatternDocumentJson doc,
        int maxRows)
    {
        var count = Math.Clamp(maxRows, 1, Math.Min(height, 10));
        var isRound = string.Equals(workingDirection, "round", StringComparison.OrdinalIgnoreCase);
        var singleStitchOnly = doc.StitchGrid.Length > 0 && doc.StitchGrid.Distinct().Count() == 1;
        var rows = new List<TeaserRowDto>(count);

        for (var rowNum = 1; rowNum <= count; rowNum++)
        {
            var y = height - rowNum; // bottom-to-top
            var rtl = isRound || rowNum % 2 == 1;
            var side = rtl ? "RS" : "WS";
            var arrow = rtl ? "←" : "→";
            var label = isRound ? "Rnd" : "Row";

            var runs = new List<(int CIdx, int SIdx, int Count)>();
            for (var step = 0; step < width; step++)
            {
                var x = rtl ? width - 1 - step : step;
                var idx = y * width + x;
                var cIdx = idx < doc.ColorGrid.Length ? doc.ColorGrid[idx] : 0;
                var sIdx = idx < doc.StitchGrid.Length ? doc.StitchGrid[idx] : 0;
                if (runs.Count > 0 && runs[^1].CIdx == cIdx && runs[^1].SIdx == sIdx)
                {
                    var last = runs[^1];
                    runs[^1] = (last.CIdx, last.SIdx, last.Count + 1);
                }
                else
                {
                    runs.Add((cIdx, sIdx, 1));
                }
            }

            string text;
            var rowSingleColor = runs.Select(r => r.CIdx).Distinct().Count() == 1;
            var firstColorName = GetColorName(doc.Palette, runs[0].CIdx);
            if (runs.Count == 1)
            {
                text = $"{runs[0].Count} {GetStitchCode(runs[0].SIdx)} across in {firstColorName}";
            }
            else if (rowSingleColor && !singleStitchOnly)
            {
                var parts = runs.Select(r => $"{r.Count} {GetStitchCode(r.SIdx)}");
                text = $"In {firstColorName}: {string.Join(", ", parts)}";
            }
            else
            {
                var parts = runs.Select(r => $"{r.Count} {GetStitchCode(r.SIdx)} in {GetColorName(doc.Palette, r.CIdx)}");
                text = string.Join(", ", parts);
            }

            rows.Add(new TeaserRowDto(rowNum, label, side, arrow, text));
        }

        return rows;
    }

    public static (List<YarnSummaryDto> Colors, double TotalYards) ComputeYarnSummary(
        int width,
        int height,
        PatternDocumentJson doc)
    {
        var total = width * height;
        var counts = new int[doc.Palette.Count];
        var yards = new double[doc.Palette.Count];

        for (var i = 0; i < total && i < doc.ColorGrid.Length; i++)
        {
            var cIdx = doc.ColorGrid[i];
            if (cIdx < 0 || cIdx >= counts.Length) continue;
            var sIdx = i < doc.StitchGrid.Length ? doc.StitchGrid[i] : 0;
            if (sIdx < 0 || sIdx >= YardsPerStitch.Length) sIdx = 0;
            counts[cIdx]++;
            yards[cIdx] += YardsPerStitch[sIdx];
        }

        var list = new List<YarnSummaryDto>();
        double sum = 0;
        for (var i = 0; i < doc.Palette.Count; i++)
        {
            if (counts[i] == 0) continue;
            var yd = Math.Round(yards[i] * 1.12, 1);
            sum += yd;
            var c = doc.Palette[i];
            list.Add(new YarnSummaryDto(c.Name, c.Hex, c.Symbol, counts[i], yd));
        }

        return (list, Math.Round(sum, 1));
    }

    private static string GetColorName(List<PaletteColorJson> palette, int idx)
        => idx >= 0 && idx < palette.Count ? palette[idx].Name : "Color";

    private static string GetStitchCode(int idx)
        => idx >= 0 && idx < StitchCodes.Length ? StitchCodes[idx] : "SC";
}
