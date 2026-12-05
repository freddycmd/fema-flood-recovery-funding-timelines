# Flood Recovery Funding Timelines: FEMA Road and Bridge Repair Projects

Exploratory pilot analysis by Frederick Frimpong Baafi, December 2026. It has not been peer reviewed.

## Question

How long do flood road and bridge repair projects wait for their first federal funding after a disaster declaration, has that changed over time, and can a simple model forecast it on later disasters?

## Data

[OpenFEMA Public Assistance Funded Projects Details, v2](https://www.fema.gov/api/open/v2/PublicAssistanceFundedProjectsDetails), pulled through the API on 2026-12-05 with the filter `damageCategoryCode eq 'C' and incidentType eq 'Flood'`.

- 45,353 projects, 45,321 with valid dates and amounts
- - 180 disasters declared between 1998-10-21 and 2025-07-22
  - - Outcome: days from declaration date to first obligation date (time to first funding), a proxy for the recovery timeline
   
    - ## Results
   
    - The median project waits 167 days for first funding (middle half 104 to 258 days, 90th percentile 378 days). About 70% of the variance in log waiting time lies between disasters.
   
    - | Declared | Projects | Median days | 90th percentile days |
    - | --- | --- | --- | --- |
    - | 1998 to 2004 | 9,284 | 86 | 146 |
    - | 2005 to 2009 | 2,628 | 82 | 193 |
    - | 2010 to 2014 | 19,091 | 176 | 297 |
    - | 2015 to 2019 | 10,126 | 258 | 511 |
    - | 2020 onward | 4,192 | 322 | 634 |
   
    - Forecast test: a linear regression on log(1 + days) using log project amount, a large-project flag, a declaration-year trend and the 12 largest states, trained on 119 disasters declared through 2017 and tested on 61 declared from 2018 (8,395 projects).
   
    - | Method | Mean error (days) | Median error (days) | R² on log scale |
    - | --- | --- | --- | --- |
    - | All-time median (148 days) | 218.6 | 160.0 | -2.03 |
    - | Recent-era median (189 days) | 187.5 | 119.0 | -0.93 |
    - | Regression model | 160.7 | 118.3 | -0.24 |
   
    - The model lowers average error but does not predict individual project waits well on later disasters.
   
    - ## Limitations
   
    - - Funding delay is not physical recovery time. FEMA publishes no road-closure data, so this does not measure road network disruption.
      - - Only projects that have received funding are included, so lags for recent disasters are probably understated.
        - - The negative out-of-sample R² means the model should not be used to forecast an individual project.
          - - Disaster-level factors such as scale, administration and state capacity are not modeled.
           
            - ## Reproduce
           
            - `analysis.js` holds the exact code that produced these numbers. It ran in a browser console on a fema.gov page, in three steps, because FEMA's API blocks some automated connections. Open the API URL in a desktop browser, paste the steps in order, and compare the output with the tables above. FEMA updates this dataset, so counts may differ slightly from the 2026-12-05 pull.
            - 
