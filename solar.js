/**
 * Sola - Solar Calculation Engine
 * Handles solar position geometry, clear-sky radiation models, transposition
 * to tilted surfaces, and shading analysis.
 */

const SolarEngine = {
    // Math Constants
    RAD: Math.PI / 180,
    DEG: 180 / Math.PI,

    // Astronomical constants
    J2000: 2451545.0,
    OBLIQUITY: 23.4397 * (Math.PI / 180), // Earth's axial tilt in radians

    // Central European monthly average cloudiness scaling factors (1 = clear sky, 0 = overcast)
    // Reflects actual climatological solar fraction for Germany/Austria/Switzerland
    CLIMATOLOGICAL_FACTORS: [
        0.18, // Jan
        0.25, // Feb
        0.35, // Mar
        0.45, // Apr
        0.48, // May
        0.48, // Jun
        0.50, // Jul
        0.50, // Aug
        0.42, // Sep
        0.32, // Oct
        0.20, // Nov
        0.15  // Dec
    ],

    // Days in each month
    DAYS_IN_MONTH: [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31],

    /**
     * Converts Date object to Julian Days since J2000
     */
    toJulianDays(date) {
        // Julian date for UTC time
        const time = date.getTime();
        const julianDate = (time / 86400000) - (date.getTimezoneOffset() / 1440) + 2440587.5;
        return julianDate - this.J2000;
    },

    /**
     * Calculates Sun coordinates (declination and right ascension)
     * @param {number} d - days since J2000
     */
    getSunCoordinates(d) {
        // Solar mean anomaly
        const g = (357.5291 + 0.98560028 * d) * this.RAD;
        // Ecliptic longitude
        const q = 280.4591 + 0.98564736 * d;
        const L = (q + 1.9154 * Math.sin(g) + 0.0200 * Math.sin(2 * g)) * this.RAD;

        // Declination
        const dec = Math.asin(Math.sin(this.OBLIQUITY) * Math.sin(L));
        // Right ascension
        const ra = Math.atan2(Math.cos(this.OBLIQUITY) * Math.sin(L), Math.cos(L));

        return { dec, ra };
    },

    /**
     * Computes Sidereal Time
     * @param {number} d - days since J2000
     * @param {number} lw - longitude west in radians
     */
    getSiderealTime(d, lw) {
        return (280.46061837 + 360.98564736629 * d) * this.RAD - lw;
    },

    /**
     * Calculates Solar Position (Azimuth and Elevation/Altitude)
     * @param {Date} date - date and time
     * @param {number} lat - latitude in degrees
     * @param {number} lng - longitude in degrees
     * @returns {Object} { azimuth: 0-360 deg, elevation: -90-90 deg }
     */
    getSolarPosition(date, lat, lng) {
        const lw = this.RAD * -lng; // longitude west
        const phi = this.RAD * lat;   // latitude
        const d = this.toJulianDays(date);

        const coords = this.getSunCoordinates(d);
        const H = this.getSiderealTime(d, lw) - coords.ra;

        // Elevation (altitude)
        const elevation = Math.asin(
            Math.sin(phi) * Math.sin(coords.dec) +
            Math.cos(phi) * Math.cos(coords.dec) * Math.cos(H)
        );

        // Azimuth (measured from South, West is positive)
        const azimuthRad = Math.atan2(
            Math.sin(H),
            Math.cos(H) * Math.sin(phi) - Math.tan(coords.dec) * Math.cos(phi)
        );

        // Convert azimuth to standard compass heading (0 = North, 90 = East, 180 = South, 270 = West)
        let compassAzimuth = (azimuthRad * this.DEG + 180) % 360;
        if (compassAzimuth < 0) compassAzimuth += 360;

        return {
            azimuth: compassAzimuth,
            elevation: elevation * this.DEG
        };
    },

    /**
     * Clear-Sky Radiation Model (Bird/Haurwitz simplified)
     * Returns direct normal (DNI) and diffuse horizontal (DHI) in W/m2
     * @param {number} elevation - sun elevation in degrees
     */
    getClearSkyRadiation(elevation) {
        if (elevation <= 0) {
            return { dni: 0, dhi: 0 };
        }

        const elRad = elevation * this.RAD;
        const solarConstant = 1367; // W/m2

        // Air mass calculation (with horizon correction)
        const am = 1 / (Math.sin(elRad) + 0.15 * Math.pow(elevation + 3.885, -1.253));

        // Direct Normal Irradiance (attenuated by atmosphere)
        const dni = solarConstant * Math.pow(0.7, Math.pow(am, 0.678));

        // Diffuse Horizontal Irradiance (sky scatter)
        const dhi = 0.3 * (solarConstant - dni * Math.sin(elRad)) * Math.sin(elRad);

        return {
            dni: Math.max(0, dni),
            dhi: Math.max(0, dhi)
        };
    },

    /**
     * Transposes horizontal solar radiation onto a tilted panel
     * @param {number} dni - Direct Normal Irradiance (W/m2)
     * @param {number} dhi - Diffuse Horizontal Irradiance (W/m2)
     * @param {number} sunElevation - sun elevation in degrees
     * @param {number} sunAzimuth - sun azimuth in degrees (0-360, N=0)
     * @param {number} panelTilt - panel tilt in degrees (0 = horizontal, 90 = vertical)
     * @param {number} panelAzimuth - panel azimuth in degrees (0-360, N=0)
     * @param {number} skyViewFactor - fraction of open sky (0 to 1, default 1.0)
     */
    getIrradianceOnTiltedSurface(dni, dhi, sunElevation, sunAzimuth, panelTilt, panelAzimuth, skyViewFactor = 1.0) {
        if (sunElevation <= 0) {
            return { total: 0, beam: 0, diffuse: 0, reflected: 0 };
        }

        const thetaSun = sunElevation * this.RAD;
        const beta = panelTilt * this.RAD;

        // Convert compass azimuths (0=North, 90=East...) to angles relative to South (South = 0, West = positive)
        const sunAzSouth = (sunAzimuth - 180) * this.RAD;
        const panelAzSouth = (panelAzimuth - 180) * this.RAD;

        // Angle of incidence (theta) between sun rays and panel normal
        const cosTheta = Math.sin(thetaSun) * Math.cos(beta) +
                         Math.cos(thetaSun) * Math.sin(beta) * Math.cos(sunAzSouth - panelAzSouth);

        // Beam component on tilted surface
        const beam = cosTheta > 0 ? dni * cosTheta : 0;

        // Isotropic diffuse component on tilted surface (adjusted for sky view obstruction)
        const diffuse = dhi * ((1 + Math.cos(beta)) / 2) * skyViewFactor;

        // Ground reflected component (assuming default albedo of 0.2)
        const ghi = dni * Math.sin(thetaSun) + dhi;
        const reflected = ghi * 0.2 * ((1 - Math.cos(beta)) / 2);

        return {
            total: beam + diffuse + reflected,
            beam,
            diffuse,
            reflected
        };
    },

    /**
     * Full system calculations across the year
     * @param {Object} params
     *   - latitude: number
     *   - longitude: number
     *   - panelWp: number (e.g. 800)
     *   - tilt: number (0-90)
     *   - azimuth: number (0-360)
     *   - shadingMask: function(azimuth, elevation) -> returns boolean (true if shaded)
     *   - skyViewFactor: number (0.0 to 1.0)
     */
    calculateProduction(params) {
        const {
            latitude,
            longitude,
            panelWp,
            tilt,
            azimuth,
            shadingMask = (() => false),
            skyViewFactor = 1.0
        } = params;

        // Average efficiency derating for system losses (inverter, wiring, temperature): 85%
        const systemLosses = 0.85;
        const panelArea = (panelWp / 1000) / 0.20; // Assume 20% panel efficiency -> Area (m2)

        const monthlyYields = Array(12).fill(0);
        const monthlyYieldsUnshaded = Array(12).fill(0);

        // We will calculate a representative day for each month (the 21st)
        const representativeDay = 21;
        
        // We'll also return hourly data for a typical day in June and December to plot on charts
        const hourlyProfiles = {
            summer: [], // June
            winter: [], // December
            spring: [], // March
            autumn: []  // September
        };

        for (let m = 0; m < 12; m++) {
            const daysInMonth = this.DAYS_IN_MONTH[m];
            const cloudFactor = this.CLIMATOLOGICAL_FACTORS[m];

            let dailyEnergyWh = 0;
            let dailyEnergyWhUnshaded = 0;

            // Loop hours of the day (0.5 to 23.5) in 1-hour steps
            for (let h = 0.5; h < 24; h += 1.0) {
                // Construct Date object for simulation day
                // We use UTC offsets for the location. Approximate CET/CEST or standard timezone
                const date = new Date(2026, m, representativeDay, Math.floor(h), (h % 1) * 60);
                
                const sunPos = this.getSolarPosition(date, latitude, longitude);

                if (sunPos.elevation > 0) {
                    const clearSky = this.getClearSkyRadiation(sunPos.elevation);

                    // 1. Unshaded calculations
                    const irradUnshaded = this.getIrradianceOnTiltedSurface(
                        clearSky.dni,
                        clearSky.dhi,
                        sunPos.elevation,
                        sunPos.azimuth,
                        tilt,
                        azimuth,
                        1.0 // Unshaded sky view factor is 1.0
                    );

                    // Power = Irradiance (W/m2) * Area (m2) * Efficiency (20%) * Loss Factor
                    // Which simplifies to: Irradiance * (panelWp / 1000) * systemLosses
                    const powerWUnshaded = irradUnshaded.total * (panelWp / 1000) * systemLosses;
                    dailyEnergyWhUnshaded += powerWUnshaded * 1.0; // 1 hour step

                    // 2. Shaded calculations (evaluate shading mask)
                    const isShaded = shadingMask(sunPos.azimuth, sunPos.elevation);
                    
                    // If shaded, the beam (DNI) component drops to 0. 
                    // Diffuse is scaled by the shading-derived sky view factor.
                    const dniActual = isShaded ? 0 : clearSky.dni;
                    const irradShaded = this.getIrradianceOnTiltedSurface(
                        dniActual,
                        clearSky.dhi,
                        sunPos.elevation,
                        sunPos.azimuth,
                        tilt,
                        azimuth,
                        skyViewFactor
                    );

                    const powerWShaded = irradShaded.total * (panelWp / 1000) * systemLosses;
                    dailyEnergyWh += powerWShaded * 1.0;

                    // Save hourly profile data for standard seasons
                    const hourlyData = {
                        hour: h,
                        elevation: sunPos.elevation,
                        azimuth: sunPos.azimuth,
                        powerUnshaded: Math.round(powerWUnshaded),
                        powerShaded: Math.round(powerWShaded),
                        isShaded
                    };

                    if (m === 5) hourlyProfiles.summer.push(hourlyData);     // June
                    if (m === 11) hourlyProfiles.winter.push(hourlyData);    // December
                    if (m === 2) hourlyProfiles.spring.push(hourlyData);     // March
                    if (m === 8) hourlyProfiles.autumn.push(hourlyData);     // September
                } else {
                    // Night time
                    const hourlyData = {
                        hour: h,
                        elevation: sunPos.elevation,
                        azimuth: sunPos.azimuth,
                        powerUnshaded: 0,
                        powerShaded: 0,
                        isShaded: false
                    };
                    if (m === 5) hourlyProfiles.summer.push(hourlyData);
                    if (m === 11) hourlyProfiles.winter.push(hourlyData);
                    if (m === 2) hourlyProfiles.spring.push(hourlyData);
                    if (m === 8) hourlyProfiles.autumn.push(hourlyData);
                }
            }

            // Monthly energy (kWh) = Daily energy (Wh) * Days in Month * Climatological cloud factor / 1000
            monthlyYields[m] = (dailyEnergyWh * daysInMonth * cloudFactor) / 1000;
            monthlyYieldsUnshaded[m] = (dailyEnergyWhUnshaded * daysInMonth * cloudFactor) / 1000;
        }

        const totalAnnualYield = monthlyYields.reduce((a, b) => a + b, 0);
        const totalAnnualYieldUnshaded = monthlyYieldsUnshaded.reduce((a, b) => a + b, 0);
        const shadingLossPercent = totalAnnualYieldUnshaded > 0 
            ? ((totalAnnualYieldUnshaded - totalAnnualYield) / totalAnnualYieldUnshaded) * 100 
            : 0;

        return {
            monthlyYields: monthlyYields.map(val => Math.round(val)),
            monthlyYieldsUnshaded: monthlyYieldsUnshaded.map(val => Math.round(val)),
            annualYield: Math.round(totalAnnualYield),
            annualYieldUnshaded: Math.round(totalAnnualYieldUnshaded),
            shadingLossPercent: Math.round(shadingLossPercent * 10) / 10,
            hourlyProfiles
        };
    },

    /**
     * Helper to get projection coordinates of an (azimuth, elevation) onto photo canvas.
     * @param {number} az - target azimuth in degrees (0-360)
     * @param {number} el - target elevation in degrees (-90-90)
     * @param {number} centerAz - camera heading azimuth (0-360)
     * @param {number} centerEl - camera tilt elevation (-90-90)
     * @param {number} hFov - horizontal Field of View in degrees
     * @param {number} canvasWidth - width of drawing canvas
     * @param {number} canvasHeight - height of drawing canvas
     */
    getCanvasCoordinates(az, el, centerAz, centerEl, hFov, canvasWidth, canvasHeight) {
        const vFov = hFov * (canvasHeight / canvasWidth);

        // Diff azimuth with wrap-around
        let dAz = az - centerAz;
        dAz = ((dAz + 180) % 360 + 360) % 360 - 180;

        // Diff elevation
        const dEl = el - centerEl;

        // Check bounds (return null if way off screen)
        if (Math.abs(dAz) > hFov * 0.75 || Math.abs(dEl) > vFov * 0.75) {
            return null;
        }

        // Map to x, y coordinates (0 to width, 0 to height)
        const x = canvasWidth * (0.5 + dAz / hFov);
        const y = canvasHeight * (0.5 - dEl / vFov);

        return { x, y };
    }
};

// Export to make it accessible to other files in browser environment
if (typeof module !== 'undefined' && module.exports) {
    module.exports = SolarEngine;
} else {
    window.SolarEngine = SolarEngine;
}
