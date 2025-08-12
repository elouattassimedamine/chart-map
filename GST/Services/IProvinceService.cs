namespace MarocMapApp.Services;

public interface IProvinceService
{
    Task<List<PopulationRow>> GetPopulationByProvinceAsync();
}