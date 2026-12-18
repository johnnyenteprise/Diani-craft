using System.Text.Json;
using Loopcraft.Web.Models;
using Loopcraft.Web.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Loopcraft.Web.Data;

/// <summary>
/// Seeds a development creator account, starter crochet patterns, and sample Phase 2
/// marketplace listings on an empty database.
/// </summary>
public static class DbSeeder
{
    public const string DemoEmail = "demo@loopcraft.studio";
    public const string DemoPassword = "CrochetDemo2026!";

    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public static async Task SeedAsync(
        ApplicationDbContext db,
        UserManager<ApplicationUser> userManager,
        ILogger logger)
    {
        if (await db.Patterns.AnyAsync())
            return;

        logger.LogInformation("Seeding Loopcraft demo users and starter crochet patterns...");

        var demoUser = await EnsureUserAsync(userManager, DemoEmail, DemoPassword, "Your Studio", "@yourstudio", isDemo: true);
        var amara = await EnsureUserAsync(userManager, "amara@creators.loopcraft.local", null, "Amara Okafor", "@amaraloops");
        var nora = await EnsureUserAsync(userManager, "nora@creators.loopcraft.local", null, "Nora Lindholm", "@nordicknot");
        var maya = await EnsureUserAsync(userManager, "maya@creators.loopcraft.local", null, "Maya Alvarez", "@mayacrafts");
        var hannah = await EnsureUserAsync(userManager, "hannah@creators.loopcraft.local", null, "Hannah Brooks", "@brooksyarn");
        var kofi = await EnsureUserAsync(userManager, "kofi@creators.loopcraft.local", null, "Kofi Mensah", "@kofistitches");

        var now = DateTime.UtcNow;

        // 1. Starter patterns owned by demo account
        var heart = BuildFolkHeart(demoUser.Id, "heart22demo", now.AddHours(-1));
        var tulip = BuildTulip(demoUser.Id, "tulip20x24", now.AddHours(-14));
        tulip.Visibility = "public";
        tulip.Listing = new MarketplaceListing
        {
            Id = Guid.NewGuid(),
            PatternId = tulip.Id,
            IsListed = true,
            PriceUsd = 5.50m,
            Category = "Home Decor",
            SkillLevel = "Beginner",
            PreviewRows = 3,
            Rating = 4.9,
            SalesCount = 18,
            Description = "Minimalist spring tulip worked in flat tapestry single crochet. Includes color chart, B&W symbol chart, yarn yardage, and full written rows.",
            PublishedAtUtc = now.AddDays(-3),
            UpdatedAtUtc = now.AddHours(-14),
        };
        var star = BuildStarburst(demoUser.Id, "star21sq", now.AddHours(-38));
        var sampler = BuildStitchSampler(demoUser.Id, "lace17x12", now.AddHours(-72));

        // 2. Community marketplace listings (owned by sample indie designers)
        var kente = BuildListedCommunity(
            amara.Id, "Heritage Diamond Cushion", "kente21demo",
            "Vibrant West-African-inspired woven tapestry panel sized for modular 18-inch throw cushions or accent tote panels. Includes PDF chart, symbol key, and written rows.",
            8.00m, "Home Decor", "Intermediate", 3, 4.9, 142, 1.0,
            [
                ("Charcoal", "#252321", " "),
                ("Mustard", "#DCA132", "●"),
                ("Terracotta", "#BE4A31", "▲"),
                ("Forest Pine", "#2E5A44", "■"),
                ("Warm Cream", "#F4EBD9", "◆"),
            ],
            [
                "GGGGGGGGGGGGGGGGGGGGG",
                "G.R.R.G.F.F.F.G.R.R.G",
                "GGGGGGGGGGGGGGGGGGGGG",
                "F.G.R.C.R.G.R.C.R.G.F",
                "F.R.C.G.C.R.C.G.C.R.F",
                "F.G.R.C.R.G.R.C.R.G.F",
                "GGGGGGGGGGGGGGGGGGGGG",
                "R.R.G.F.F.C.F.F.G.R.R",
                "R.G.F.C.G.G.G.C.F.G.R",
                "G.F.C.G.R.C.R.G.C.F.G",
                "F.C.G.R.C.G.C.R.G.C.F",
                "G.F.C.G.R.C.R.G.C.F.G",
                "R.G.F.C.G.G.G.C.F.G.R",
                "R.R.G.F.F.C.F.F.G.R.R",
                "GGGGGGGGGGGGGGGGGGGGG",
                "F.G.R.C.R.G.R.C.R.G.F",
                "F.R.C.G.C.R.C.G.C.R.F",
                "F.G.R.C.R.G.R.C.R.G.F",
                "GGGGGGGGGGGGGGGGGGGGG",
                "G.R.R.G.F.F.F.G.R.R.G",
                "GGGGGGGGGGGGGGGGGGGGG",
            ],
            new() { ['.'] = 0, ['G'] = 1, ['R'] = 2, ['F'] = 3, ['C'] = 4 },
            now.AddDays(-5));

        var moon = BuildListedCommunity(
            nora.Id, "Crescent Over Hills Hanging", "moon20demo",
            "Dreamy nursery or studio wall tapestry featuring a crescent moon above layered indigo hills. Works beautifully with worsted cotton yarn and a wooden dowel.",
            6.50m, "Wall Hangings", "Beginner", 3, 4.8, 89, 0.9,
            [
                ("Midnight", "#1F2C43", " "),
                ("Denim Blue", "#4B6B8A", "▲"),
                ("Honey Gold", "#E8BE5E", "●"),
                ("Soft White", "#F9F6EE", "★"),
            ],
            [
                "....................",
                "..W............W....",
                ".......W............",
                "..............W.....",
                "........GGGG........",
                "......GGGGGGGG......",
                ".....GGGGG...W......",
                "....GGGGG...........",
                "...GGGGG......W.....",
                "...GGGG.............",
                "...GGGG....W........",
                "...GGGG.............",
                "...GGGGG............",
                "....GGGGG......W....",
                ".....GGGGG..........",
                "......GGGGGGGG......",
                "........GGGG........",
                "....................",
                "..DDDD........DDDD..",
                ".DDDDDD......DDDDDD.",
                "DDDDDDDD....DDDDDDDD",
                "DDDDDDDDDDDDDDDDDDDD",
                "DDDDDDDDDDDDDDDDDDDD",
                "DDDDDDDDDDDDDDDDDDDD",
            ],
            new() { ['.'] = 0, ['D'] = 1, ['G'] = 2, ['W'] = 3 },
            now.AddDays(-8));

        var leaf = BuildListedCommunity(
            maya.Id, "Monstera Leaf Tote Panel", "leaf22demo",
            "Clean 3-color botanical monstera graph perfect for market totes or zippered pouches. Minimal yarn floats make it ideal for first-time tapestry crocheters.",
            7.00m, "Bags & Totes", "Beginner", 4, 5.0, 214, 1.0,
            [
                ("Oatmeal", "#F6F0E6", " "),
                ("Sage Leaf", "#6E8F76", "●"),
                ("Forest Pine", "#2F4F3E", "■"),
            ],
            [
                "......................",
                "......................",
                ".........FFFF.........",
                ".......FFSSSSFF.......",
                "......FSSSFSSSSF......",
                ".....FSSSSFSSSSSF.....",
                "....FSS..SF..SSSSF....",
                "....FSSSSSFSSSSSSF....",
                "...FSSSSSSFSSSSSSSF...",
                "...FS...SSFSS...SSF...",
                "...FSSSSSSFSSSSSSSF...",
                "...FSSSSSSFSSSSSSSF...",
                "....FS..SSFSS..SSF....",
                "....FSSSSSFSSSSSSF....",
                ".....FSSSSFSSSSSF.....",
                "......FFSSFSSFFF......",
                "........FFFFF.........",
                "..........FF..........",
                "..........FF..........",
                ".........FFF..........",
                "......................",
                "......................",
            ],
            new() { ['.'] = 0, ['S'] = 1, ['F'] = 2 },
            now.AddDays(-11));

        var checker = BuildListedCommunity(
            hannah.Id, "Retro Checkered Mug Rug", "check20demo",
            "Playful checkerboard desk coaster framed in espresso. Add optional short fringe on both ends for a cozy boutique look.",
            3.50m, "Home Decor", "Beginner", 3, 4.7, 63, 0.9,
            [
                ("Warm Cream", "#F5EDE0", " "),
                ("Terracotta", "#C65B3F", "●"),
                ("Blush Rose", "#E6A89B", "▲"),
                ("Espresso", "#3A2B24", "■"),
            ],
            [
                "EEEEEEEEEEEEEEEEEEEE",
                "ETTT...BBBTTT...BBBE",
                "ETTT...BBBTTT...BBBE",
                "ETTT...BBBTTT...BBBE",
                "E...BBBTTT...BBBTTTE",
                "E...BBBTTT...BBBTTTE",
                "E...BBBTTT...BBBTTTE",
                "EBBBTTT...BBBTTT...E",
                "EBBBTTT...BBBTTT...E",
                "EBBBTTT...BBBTTT...E",
                "ETTT...BBBTTT...BBBE",
                "ETTT...BBBTTT...BBBE",
                "ETTT...BBBTTT...BBBE",
                "EEEEEEEEEEEEEEEEEEEE",
            ],
            new() { ['.'] = 0, ['T'] = 1, ['B'] = 2, ['E'] = 3 },
            now.AddDays(-14));

        var waves = BuildListedCommunity(
            kofi.Id, "Coastal Tide Throw Panel", "waves24demo",
            "Repeatable ocean-wave blanket motif worked in soothing indigo, sky mist, and warm sand. Tile horizontally to scale from baby blanket to king-size throw.",
            9.50m, "Blankets & Graphgans", "Intermediate", 4, 4.9, 97, 0.9,
            [
                ("Soft White", "#FAF7F0", " "),
                ("Sky Mist", "#9FBAD1", "▲"),
                ("Denim Blue", "#4B6B8A", "●"),
                ("Midnight", "#22314A", "■"),
                ("Sandstone", "#DFC7A3", "◆"),
                ("Honey Gold", "#E3B65B", "★"),
            ],
            [
                "SSSSSSSSSSSSSSSSSSSSSSSS",
                "SSSSSSSSSSSSSSSSSSGGGSSS",
                "SSSSSSSSSSSSSSSSSGGGGGS.",
                "SSSSSS...SSSSSSSSSGGGS..",
                "SSS...SSS...SSSSSSSSSSSS",
                "...DDSSSSSDD...SSSSSSSSS",
                "DDDDD..S..DDDDD..DDDDDDD",
                "DDDDDDDDDDDDDDDD.DDDDDDD",
                "..MMDDDDDDDDDDDD..MMDDDD",
                "MMMM...DDDDDD...MMMM...D",
                "MMMMMMM......MMMMMMM...M",
                "MMMMMMMMMMMMMMMMMMMMMMMM",
                "....MMMMMMMM....MMMMMMMM",
                "CCCC........CCCC........",
                "CCCCCCCCCCCCCCCCCCCCCCCC",
                "CCC..CCCCCCCC..CCCCCC..C",
                "CCCCCCCCCCCCCCCCCCCCCCCC",
                "CCCCCCCCCCCCCCCCCCCCCCCC",
            ],
            new() { ['.'] = 0, ['S'] = 1, ['D'] = 2, ['M'] = 3, ['C'] = 4, ['G'] = 5 },
            now.AddDays(-17));

        db.Patterns.AddRange(heart, tulip, star, sampler, kente, moon, leaf, checker, waves);
        await db.SaveChangesAsync();

        logger.LogInformation("Seed complete. Demo login: {Email}", DemoEmail);
    }

    /// <summary>Creates a welcome starter pattern for a newly registered user.</summary>
    public static async Task CreateWelcomePatternAsync(ApplicationDbContext db, string userId)
    {
        var welcome = BuildFolkHeart(userId, PatternService.GenerateShareToken(), DateTime.UtcNow);
        welcome.Title = "My First Folk Heart";
        welcome.Visibility = "private";
        db.Patterns.Add(welcome);
        await db.SaveChangesAsync();
    }

    private static async Task<ApplicationUser> EnsureUserAsync(
        UserManager<ApplicationUser> userManager,
        string email,
        string? password,
        string displayName,
        string handle,
        bool isDemo = false)
    {
        var existing = await userManager.FindByEmailAsync(email);
        if (existing is not null) return existing;

        var user = new ApplicationUser
        {
            UserName = email,
            Email = email,
            EmailConfirmed = true,
            DisplayName = displayName,
            Handle = handle,
            IsDemoAccount = isDemo,
            CreatedAtUtc = DateTime.UtcNow,
        };

        var pwd = password ?? $"Nologin_{Guid.NewGuid():N}A1!";
        var result = await userManager.CreateAsync(user, pwd);
        if (!result.Succeeded)
        {
            var msg = string.Join("; ", result.Errors.Select(e => e.Description));
            throw new InvalidOperationException($"Failed to seed user {email}: {msg}");
        }
        return user;
    }

    private static Pattern BuildFolkHeart(string userId, string token, DateTime ts)
        => BuildFromAscii(
            userId, "Terracotta Folk Heart", token,
            "Cozy Scandinavian-inspired tapestry square with a shaded terracotta heart and dotted sage border. Great for pillow fronts, coasters, or patchwork blankets.",
            "tapestry", "flat", 1.0, "unlisted",
            [
                ("Oatmeal", "#F6F0E6", " "),
                ("Terracotta", "#C65B3F", "●"),
                ("Rust Clay", "#943B26", "▲"),
                ("Blush Rose", "#E8B0A2", "◆"),
                ("Sage Leaf", "#6E8F76", "■"),
            ],
            [
                "......................",
                ".SSS..............SSS.",
                ".S.S..S...SS...S..S.S.",
                ".SS................SS.",
                "......................",
                ".....TTTT....TTTT.....",
                ".S..TTBBTT..TTTTTT..S.",
                "...TBBBTTTTTTTTTTRT...",
                "...TBBTTTTTTTTTTTRT...",
                "...TBTTTTTTTTTTTTRT...",
                ".S.TTTTTTTTTTTTTTRT.S.",
                ".S..TTTTTTTTTTTTTR..S.",
                ".....TTTTTTTTTTTR.....",
                "......TTTTTTTTTR......",
                ".......TTTTTTTR.......",
                ".S......TTTTTR......S.",
                ".........TTTR.........",
                "..........TT..........",
                ".SS................SS.",
                ".S.S..S...SS...S..S.S.",
                ".SSS..............SSS.",
                "......................",
            ],
            new() { ['.'] = 0, ['T'] = 1, ['R'] = 2, ['B'] = 3, ['S'] = 4 },
            null, ts);

    private static Pattern BuildTulip(string userId, string token, DateTime ts)
        => BuildFromAscii(
            userId, "Botanical Tulip Coaster", token,
            "Minimalist spring tulip worked in flat tapestry single crochet. Quick 45-minute scrap-yarn project with crisp color-block chart and row-by-row written instructions.",
            "tapestry", "flat", 0.9, "public",
            [
                ("Warm Cream", "#F4ECDD", " "),
                ("Sage Leaf", "#6E8F76", "▲"),
                ("Forest Pine", "#345443", "■"),
                ("Terracotta", "#C65B3F", "●"),
                ("Blush Rose", "#E6A89B", "◆"),
                ("Rust Clay", "#9A3D28", "★"),
            ],
            [
                "....................",
                "....................",
                ".....T...TT...T.....",
                "....TTT.TTTT.TTT....",
                "....TBBTTTTTTBRT....",
                "...TTBBTTTTTTBRTT...",
                "...TTBTTTTTTTTBRT...",
                "...TTBTTTTTTTTBRT...",
                "...TTTTTTTTTTTTRT...",
                "....TTTTTTTTTTRT....",
                ".....TTTTTTTTTT.....",
                "......TTTTTTRT......",
                "........FFFF........",
                ".........FF.........",
                "....ss...FF...ss....",
                "...sSSs..FF..sSSs...",
                "...sSSFs.FF.sFSSs...",
                "....sSFS.FF.SFSs....",
                ".....sFFsFFsFFs.....",
                "......sFFFFFFs......",
                ".......sFFFFs.......",
                ".........FF.........",
                "....................",
                "....................",
            ],
            new() { ['.'] = 0, ['s'] = 1, ['S'] = 1, ['F'] = 2, ['T'] = 3, ['B'] = 4, ['R'] = 5 },
            null, ts);

    private static Pattern BuildStarburst(string userId, string token, DateTime ts)
        => BuildFromAscii(
            userId, "Midnight Starburst Square", token,
            "Bold 8-point celestial motif framed inside a crisp cream border. Repeat 4×4 for a striking heirloom throw blanket.",
            "tapestry", "flat", 1.0, "private",
            [
                ("Midnight", "#22314A", " "),
                ("Warm Cream", "#F3EAD8", "●"),
                ("Honey Gold", "#E4B853", "★"),
                ("Terracotta", "#C65B3F", "◆"),
            ],
            [
                ".....................",
                ".CCCCCCCCCCCCCCCCCCC.",
                ".C.................C.",
                ".C..T.....G.....T..C.",
                ".C...T....G....T...C.",
                ".C....T..GGG..T....C.",
                ".C.....C.GGG.C.....C.",
                ".C......CGGGC......C.",
                ".C.....GCGGGCG.....C.",
                ".C...GGGGTTTGGGG...C.",
                ".C.GGGGGTTCTTGGGGG.C.",
                ".C...GGGGTTTGGGG...C.",
                ".C.....GCGGGCG.....C.",
                ".C......CGGGC......C.",
                ".C.....C.GGG.C.....C.",
                ".C....T..GGG..T....C.",
                ".C...T....G....T...C.",
                ".C..T.....G.....T..C.",
                ".C.................C.",
                ".CCCCCCCCCCCCCCCCCCC.",
                ".....................",
            ],
            new() { ['.'] = 0, ['C'] = 1, ['G'] = 2, ['T'] = 3 },
            null, ts);

    private static Pattern BuildStitchSampler(string userId, string token, DateTime ts)
        => BuildFromAscii(
            userId, "Textured Stripe Stitch Sampler", token,
            "Demonstrates mixed CYC crochet stitch symbols (CH, SC, HDC, DC, SL, INC, DEC) with accurate 1:1.25 stitch height scaling and symbol-aware written instructions.",
            "standard", "flat", 1.25, "private",
            [
                ("Oatmeal", "#F6F0E6", " "),
                ("Eucalyptus", "#C7D8CD", "▲"),
                ("Sage Leaf", "#89A991", "■"),
                ("Blush Rose", "#E9B9AD", "●"),
            ],
            [
                "SSSSSSSSSSSSSSSSS",
                "EEEEEEEEEEEEEEEEE",
                ".................",
                "TTTTTTTTTTTTTTTTT",
                ".................",
                "EEEEEEEEEEEEEEEEE",
                "SSSSSSSSSSSSSSSSS",
                ".................",
                "TTTTTTTTTTTTTTTTT",
                ".................",
                "EEEEEEEEEEEEEEEEE",
                "SSSSSSSSSSSSSSSSS",
            ],
            new() { ['.'] = 0, ['E'] = 1, ['S'] = 2, ['T'] = 3 },
            [
                "xxxxxxxxxxxxxxxxx",
                "dhdohddhdohddhdoh",
                "xoxoxoxoxoxoxoxox",
                "dhxvhx^hxvhx^hxhd",
                "xoxoxoxoxoxoxoxox",
                "d.hd.hd.hd.hd.hd.",
                "xxxxxxxxxxxxxxxxx",
                "ooodooodooodooodo",
                "dhxvhx^hxvhx^hxhd",
                "xoxoxoxoxoxoxoxox",
                "dhdhdhdhdhdhdhdhd",
                "ooooooooooooooooo",
            ],
            ts);

    private static Pattern BuildListedCommunity(
        string userId, string title, string token, string desc,
        decimal priceUsd, string category, string skill, int previewRows,
        double rating, int sales, double gauge,
        (string Name, string Hex, string Symbol)[] palette,
        string[] rows, Dictionary<char, int> map, DateTime ts)
    {
        var pat = BuildFromAscii(userId, title, token, desc, "tapestry", "flat", gauge, "public", palette, rows, map, null, ts);
        pat.Listing = new MarketplaceListing
        {
            Id = Guid.NewGuid(),
            PatternId = pat.Id,
            IsListed = true,
            PriceUsd = priceUsd,
            Category = category,
            SkillLevel = skill,
            PreviewRows = previewRows,
            Rating = rating,
            SalesCount = sales,
            Description = desc,
            PublishedAtUtc = ts,
            UpdatedAtUtc = ts,
        };
        return pat;
    }

    private static Pattern BuildFromAscii(
        string userId, string title, string token, string desc,
        string craftType, string direction, double gauge, string visibility,
        (string Name, string Hex, string Symbol)[] palette,
        string[] colorRows, Dictionary<char, int> colorMap,
        string[]? stitchRows, DateTime ts)
    {
        var h = colorRows.Length;
        var w = colorRows[0].Length;
        var colorGrid = new int[w * h];
        var stitchGrid = new int[w * h];

        var sMap = new Dictionary<char, int>
        {
            ['x'] = 0, // SC
            ['h'] = 1, // HDC
            ['d'] = 2, // DC
            ['t'] = 3, // TR
            ['o'] = 4, // CH
            ['.'] = 5, // SL
            ['v'] = 6, // INC
            ['^'] = 7, // DEC
        };

        for (var y = 0; y < h; y++)
        {
            for (var x = 0; x < w; x++)
            {
                colorGrid[y * w + x] = colorMap.GetValueOrDefault(colorRows[y][x], 0);
                if (stitchRows is not null)
                    stitchGrid[y * w + x] = sMap.GetValueOrDefault(stitchRows[y][x], 0);
            }
        }

        var doc = new PatternDocumentJson
        {
            SchemaVersion = 1,
            Palette = palette.Select((c, i) => new PaletteColorJson { Index = i, Name = c.Name, Hex = c.Hex, Symbol = c.Symbol }).ToList(),
            Stitches = InstructionFormatter.StitchCodes.ToList(),
            ColorGrid = colorGrid,
            StitchGrid = stitchGrid,
        };

        return new Pattern
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            SchemaVersion = 1,
            Title = title,
            Description = desc,
            CraftType = craftType,
            WorkingDirection = direction,
            Width = w,
            Height = h,
            GaugeRatio = gauge,
            PatternDataJson = JsonSerializer.Serialize(doc, JsonOpts),
            Visibility = visibility,
            ShareToken = token,
            CreatedAtUtc = ts,
            UpdatedAtUtc = ts,
            ConcurrencyStamp = Guid.NewGuid().ToString("N"),
        };
    }
}
