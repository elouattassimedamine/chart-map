using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using MarocMapApp.Services;

public class ProvinceService : IProvinceService
{
    private static readonly Dictionary<string, double> _data = new()
    {
        ["0101"] = 350000, // Code Province + valeur
        ["0102"] = 420000,
        // ...
    };

    public Task<List<PopulationRow>> GetPopulationByProvinceAsync()
    {
        var list = _data.Select(kv => new PopulationRow
        {
            GeoCode = kv.Key,
            Value = kv.Value
        }).ToList();

        return Task.FromResult(list);
    }
}