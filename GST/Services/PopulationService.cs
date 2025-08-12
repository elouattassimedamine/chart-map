// Services/PopulationService.cs
namespace MarocMapApp.Services;

public sealed class PopulationRow
{
    public string GeoCode { get; set; } = default!;
    public double Value { get; set; }
}

public interface IPopulationService
{
    Task<List<DateOnly>> GetAvailableDatesAsync();
    Task<List<PopulationRow>> GetPopulationByRegionAsync(DateOnly date);
}

public sealed class PopulationService : IPopulationService
{
    // Base 2020 (exemple), codes "01".."12"
    private static readonly Dictionary<string, double> _base2020 = new()
    {
        ["01"] = 3700000,
        ["02"] = 2200000,
        ["03"] = 4400000,
        ["04"] = 4700000,
        ["05"] = 2500000,
        ["06"] = 7600000,
        ["07"] = 4800000,
        ["08"] = 1900000,
        ["09"] = 2100000,
        ["10"] = 1100000,
        ["11"] = 600000,
        ["12"] = 400000
    };

    // Dates disponibles (annuelles 2018..2025)
    private static readonly List<DateOnly> _dates = Enumerable
        .Range(2018, 8)
        .Select(y => new DateOnly(y, 1, 1))
        .ToList();

    public Task<List<DateOnly>> GetAvailableDatesAsync() => Task.FromResult(_dates);

    public Task<List<PopulationRow>> GetPopulationByRegionAsync(DateOnly date)
    {
        // Croissance annuelle simple : +1.6%/an par défaut
        var yearsFrom2020 = date.Year - 2020;
        var growth = Math.Pow(1.016, yearsFrom2020);

        // Petite variation par région (pour un rendu plus vivant)
        double RegionFactor(string code) => code switch
        {
            "06" => 1.01, // Casablanca-Settat un poil plus dynamique
            "01" => 1.008,
            "04" => 1.007,
            "07" => 1.006,
            _    => 1.0
        };

        var list = _base2020.Select(kv =>
            new PopulationRow
            {
                GeoCode = kv.Key,
                Value = Math.Round(kv.Value * growth * RegionFactor(kv.Key))
            }).ToList();

        return Task.FromResult(list);
    }
}