using System.Globalization;
using System.Text;
using Loopcraft.Web.Models;

namespace Loopcraft.Web.Services;

/// <summary>
/// Generates a lightweight, XML-safe SVG thumbnail data URL on the server.
/// Uses run-length horizontal spans to stay compact and avoids exposing row numbers,
/// stitch symbols, or raw integer arrays on locked paid marketplace listings.
/// </summary>
public static class ChartPreviewSvgGenerator
{
    public static string BuildDataUrl(int width, int height, double gaugeRatio, PatternDocumentJson doc, bool watermark = false)
    {
        var ratio = Math.Clamp(gaugeRatio, 0.4, 3.0);
        const double viewW = 360;
        const double viewH = 248;
        const double pad = 18;

        var scale = Math.Min((viewW - pad * 2) / width, (viewH - pad * 2) / (height * ratio));
        var cw = scale;
        var ch = scale * ratio;
        var gw = width * cw;
        var gh = height * ch;
        var ox = (viewW - gw) / 2.0;
        var oy = (viewH - gh) / 2.0;

        static string F(double v) => v.ToString("0.##", CultureInfo.InvariantCulture);

        var sb = new StringBuilder(2048);
        sb.Append($"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {F(viewW)} {F(viewH)}'>");
        sb.Append("<rect width='100%' height='100%' fill='#EFEAE1'/>");
        sb.Append($"<rect x='{F(ox - 6)}' y='{F(oy - 6)}' width='{F(gw + 12)}' height='{F(gh + 12)}' rx='6' fill='#FFFFFF' stroke='#DDD5C8'/>");

        // Horizontal run-length rectangles
        for (var y = 0; y < height; y++)
        {
            var x = 0;
            while (x < width)
            {
                var idx = y * width + x;
                var cIdx = idx < doc.ColorGrid.Length ? doc.ColorGrid[idx] : 0;
                var run = 1;
                while (x + run < width)
                {
                    var nIdx = y * width + x + run;
                    var nc = nIdx < doc.ColorGrid.Length ? doc.ColorGrid[nIdx] : 0;
                    if (nc != cIdx) break;
                    run++;
                }

                var hex = cIdx >= 0 && cIdx < doc.Palette.Count ? doc.Palette[cIdx].Hex : "#F6F0E6";
                sb.Append($"<rect x='{F(ox + x * cw)}' y='{F(oy + y * ch)}' width='{F(run * cw + 0.3)}' height='{F(ch + 0.3)}' fill='{hex}'/>");
                x += run;
            }
        }

        sb.Append($"<rect x='{F(ox)}' y='{F(oy)}' width='{F(gw)}' height='{F(gh)}' fill='none' stroke='rgba(35,31,27,0.35)' stroke-width='1'/>");

        if (watermark)
        {
            sb.Append($"<g transform='translate({F(viewW / 2)},{F(viewH / 2)}) rotate(-20)' opacity='0.26'>");
            sb.Append("<rect x='-64' y='-14' width='128' height='28' rx='6' fill='#231F1B'/>");
            sb.Append("<text x='0' y='5' text-anchor='middle' font-family='sans-serif' font-size='12' font-weight='700' letter-spacing='2' fill='#FFFFFF'>PREVIEW</text>");
            sb.Append("</g>");
        }

        sb.Append("</svg>");
        return "data:image/svg+xml;utf8," + Uri.EscapeDataString(sb.ToString());
    }
}
