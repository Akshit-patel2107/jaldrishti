# JALDRISHTI — External Data Sources & Provenance Policy

Every external API call routes through `/lib/external/http.ts` with:
- Explicit `User-Agent` header (`JALDRISHTI/1.0`)
- `AbortController` timeout (`25s–95s`)
- Per-provider rate limiting
- 3x exponential backoff with random jitter on `429` / `5xx`
- Per-provider circuit breaker (`60s` open after 5 consecutive failures)
- Persistent caching in `ExternalFetchCache` with `requestKey` SHA-256, `fetchedAt`, and `expiresAt`

| Provider | Endpoint | Purpose | Cache TTL | Failure Behavior |
| :--- | :--- | :--- | :--- | :--- |
| **Nominatim** | `nominatim.openstreetmap.org/search` | District MultiPolygon / BBox | 30 days | Returns real error or stale cached response with timestamp |
| **Overpass API** | `overpass-api.de/api/interpreter` (mirror `overpass.kumi.systems`) | Traditional water body geometries & tags | 7 days | Falls back to mirror; records job error if both fail |
| **NASA POWER** | `power.larc.nasa.gov/api/temporal/daily/point` | 5-year daily `PRECTOTCORR` rainfall (mm/day) | 30 days | Sets `rainfallMmYr = null`; never fabricates rainfall |
| **ISRIC SoilGrids v2** | `rest.isric.org/soilgrids/v2.0/properties/query` | `0-5cm` sand, silt, clay (g/kg -> %) | 90 days | Marks soil fields null; shows provider notice |
| **AWS Terrarium** | `s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png` | 16-bit RGB elevation tiles for slope & D8 | 90 days | Marks DEM/catchment null on fetch error |
| **Element84 Earth Search STAC** | `earth-search.aws.element84.com/v1/search` + AWS S3 COGs | Sentinel-2 L2A B03/B04/B08/B11 scenes | 24 hours | Returns `NO_VALID_SCENE` if no <30% cloud scene exists |
