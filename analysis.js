// Flood recovery funding timelines: FEMA road and bridge repair projects.
// How to run: open https://www.fema.gov/api/open/v2/PublicAssistanceFundedProjectsDetails?$top=1
// in a desktop browser (so fetch() is same-origin), open the developer console,
// and paste each STEP in order. Each step prints its results.

// ---------- STEP 1: pull the data (category C roads and bridges, incident type Flood) ----------
const f = encodeURIComponent("damageCategoryCode eq 'C' and incidentType eq 'Flood'");
const sel = "disasterNumber,declarationDate,firstObligationDate,lastObligationDate,county,stateAbbreviation,projectAmount,totalObligated,projectSize,projectProcessStep,pwNumber";
let all = [];
for (let skip = 0; skip < 46000; skip += 10000) {
  const r = await fetch(`/api/open/v2/PublicAssistanceFundedProjectsDetails?$filter=${f}&$top=10000&$skip=${skip}&$orderby=disasterNumber,pwNumber&$select=${sel}`).then(r => r.json());
  all = all.concat(r.PublicAssistanceFundedProjectsDetails);
}
window.D = all;
console.log({ n: all.length, uniqDisasters: new Set(all.map(x => x.disasterNumber)).size });

// ---------- STEP 2: descriptive statistics (time to first funding = first obligation date minus declaration date) ----------
{
  const D = window.D;
  const day = 86400000;
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); const i = (s.length - 1) * p; const lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
  const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
  const rows = D.map(x => ({
    dn: x.disasterNumber, st: x.stateAbbreviation, size: x.projectSize,
    decl: new Date(x.declarationDate), first: x.firstObligationDate ? new Date(x.firstObligationDate) : null, last: x.lastObligationDate ? new Date(x.lastObligationDate) : null,
    amt: x.projectAmount, tot: x.totalObligated
  }));
  const ok = rows.filter(r => r.first && r.last && r.first >= r.decl && r.amt > 0 && r.tot >= 0);
  ok.forEach(r => { r.lag = (r.first - r.decl) / day; r.span = (r.last - r.first) / day; r.yr = r.decl.getUTCFullYear(); });
  const lagQ = a => ({ n: a.length, p25: +q(a, .25).toFixed(0), median: +q(a, .5).toFixed(0), p75: +q(a, .75).toFixed(0), p90: +q(a, .9).toFixed(0) });
  const group = key => { const m = {}; ok.forEach(r => { (m[key(r)] ??= []).push(r.lag); }); return Object.entries(m).map(([k, a]) => ({ k, n: a.length, median: +q(a, .5).toFixed(0), p90: +q(a, .9).toFixed(0) })); };
  window.OK = ok;
  console.log({
    usable: ok.length,
    overallLag: lagQ(ok.map(r => r.lag)),
    medianTotalObligated: Math.round(q(ok.map(r => r.tot), .5)),
    meanTotalObligated: Math.round(mean(ok.map(r => r.tot))),
    byEra: group(r => r.yr < 2005 ? '1998-2004' : r.yr < 2010 ? '2005-2009' : r.yr < 2015 ? '2010-2014' : r.yr < 2020 ? '2015-2019' : '2020+').sort((a, b) => a.k.localeCompare(b.k)),
    bySize: group(r => r.size)
  });
}

// ---------- STEP 3: forecast model with a time-based holdout (train: declared <= 2017, test: >= 2018) ----------
{
  const ok = window.OK;
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); const i = (s.length - 1) * p; const lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
  const stCount = {}; ok.forEach(r => stCount[r.st] = (stCount[r.st] || 0) + 1);
  const topSt = Object.entries(stCount).sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]);
  const feat = r => [1, Math.log(r.amt + 1), r.size === 'Large' ? 1 : 0, r.yr - 2010, ...topSt.map(s => r.st === s ? 1 : 0)];
  const train = ok.filter(r => r.yr <= 2017), test = ok.filter(r => r.yr >= 2018);
  const solve = (A, b) => { const n = b.length; const M = A.map((row, i) => [...row, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j;[M[i], M[p]] = [M[p], M[i]]; for (let j = i + 1; j < n; j++) { const f = M[j][i] / M[i][i]; for (let k = i; k <= n; k++) M[j][k] -= f * M[i][k]; } } const x = Array(n).fill(0); for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; } return x; };
  function ols(rows, ridge = 1e-6) {
    const X = rows.map(feat), y = rows.map(r => Math.log(1 + r.lag)); const p = X[0].length;
    const A = Array.from({ length: p }, () => Array(p).fill(0)); const b = Array(p).fill(0);
    X.forEach((x, i) => { for (let a = 0; a < p; a++) { b[a] += x[a] * y[i]; for (let c = 0; c < p; c++) A[a][c] += x[a] * x[c]; } });
    for (let a = 1; a < p; a++) A[a][a] += ridge; return solve(A, b);
  }
  const beta = ols(train);
  const model = r => Math.exp(feat(r).reduce((s, v, i) => s + v * beta[i], 0)) - 1;
  const evalSet = (rows, f) => {
    const ae = rows.map(r => Math.abs(f(r) - r.lag)); const yl = rows.map(r => Math.log(1 + r.lag)); const my = yl.reduce((a, b) => a + b, 0) / yl.length;
    const sst = yl.reduce((s, v) => s + (v - my) ** 2, 0); const sse = rows.map((r, i) => (Math.log(1 + Math.max(0, f(r))) - yl[i]) ** 2).reduce((a, b) => a + b, 0);
    return { MAE_days: +(ae.reduce((a, b) => a + b, 0) / ae.length).toFixed(1), medAE_days: +q(ae, .5).toFixed(1), R2_log: +(1 - sse / sst).toFixed(3) };
  };
  const trainMedian = q(train.map(r => r.lag), .5);
  const recentMedian = q(train.filter(r => r.yr >= 2013).map(r => r.lag), .5);
  console.log({
    split: { train: train.length, test: test.length, trainDisasters: new Set(train.map(r => r.dn)).size, testDisasters: new Set(test.map(r => r.dn)).size },
    baselineAllTimeMedian: { value: Math.round(trainMedian), ...evalSet(test, () => trainMedian) },
    baselineRecentEraMedian: { value: Math.round(recentMedian), ...evalSet(test, () => recentMedian) },
    model: evalSet(test, model),
    inSample: evalSet(train, model)
  });
}
