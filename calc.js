(function (root) {
  var TAX = 0.20315;
  function pmt(balance, annualRate, N) {
    var i = (annualRate / 100) / 12;
    if (balance <= 0 || N <= 0) return 0;
    if (i === 0) return balance / N;
    var f = Math.pow(1 + i, N);
    return balance * i * f / (f - 1);
  }
  // simulate payoff with fixed monthly payment pay, starting balance bal
  function payoff(bal, annualRate, pay, maxN) {
    var i = (annualRate / 100) / 12, n = 0, interest = 0, last = pay;
    while (bal > 0.005 && n < maxN + 600) {
      var it = bal * i; interest += it; n++;
      var p = Math.min(pay, bal + it);
      bal = bal + it - p; last = p;
      if (pay <= it && i > 0) break;
    }
    return { n: n, interest: interest, last: last };
  }
  // future value of level monthly contribution c for m months at annual g, after-tax gains
  function fvAnnuity(c, m, g, taxRate, up) {
    up = up || 0;
    var rm = Math.pow(1 + g, 1 / 12) - 1, fv = up;
    if (m <= 0 || c <= 0) { return fv; }
    for (var k = 0; k < m; k++) fv = fv * (1 + rm) + c;
    var principal = c * m + up, gain = Math.max(0, fv - principal);
    return fv - gain * taxRate;
  }
  function fvLump(L, m, g, taxRate) {
    if (L <= 0) return 0;
    var fv = L * Math.pow(1 + g, m / 12), gain = Math.max(0, fv - L);
    return fv - gain * taxRate;
  }
  function fvMonthly(c, m, g, taxRate) { return fvAnnuity(c, m, g, taxRate); }
  function compute(inp) {
    var s = {
      rate: Math.max(0, +inp.rate || 0), balance: Math.max(0, +inp.balance || 0),
      years: Math.max(0, +inp.years || 0), lump: Math.max(0, +inp.lump || 0),
      monthly: Math.max(0, +inp.monthly || 0), yield_: Math.max(0, +inp.yield || 0),
      account: inp.account === 'tokutei' ? 'tokutei' : 'nisa',
      guarantee: inp.guarantee === 'kikan' ? 'kikan' : 'jinteki',
      cash: +inp.cash || 0, expense: +inp.expense || 0,
      months: +inp.emergencyMonths > 0 ? +inp.emergencyMonths : 3,
      mode: inp.mode === 'monthly' ? 'monthly' : 'lump'
    };
    var tax = s.account === 'tokutei' ? TAX : 0;
    var N = Math.round(s.years * 12);
    var out = { N: N, M: 0, shortened: 0, saved: 0, netA: 0, netB: 0, diff: 0, breakEven: 0,
      badge: '', emergency: null, alerts: [], notes: [], valid: true };
    var extra = s.mode === 'lump' ? s.lump : s.monthly;
    if (s.balance <= 0 || N <= 0) {
      out.valid = false; out.badge = '残高と残返還期間を入力してください'; return out;
    }
    var M = pmt(s.balance, s.rate, N); out.M = M;
    // emergency
    if (s.cash > 0 && s.expense > 0) {
      var req = s.expense * s.months, short = req - s.cash;
      out.emergency = { required: req, shortage: Math.max(0, short), ok: short <= 0, months: s.months };
    }
    if (extra <= 0) { out.badge = '余裕資金を入力してください'; out.valid = false; return out; }
    var base = payoff(s.balance, s.rate, M, N);
    var ra;
    var full = false;
    if (s.mode === 'lump') {
      var nb = s.balance - s.lump;
      if (nb <= 0) { full = true; ra = { n: 0, interest: 0 }; out.shortened = N; }
      else { ra = payoff(nb, s.rate, M, N); out.shortened = Math.max(0, N - ra.n); }
      out.saved = Math.max(0, base.interest - ra.interest);
      var up = full ? Math.max(0, s.lump - s.balance) : Math.max(0, M - ra.last);
      out.up = up;
      out.netA = fvAnnuity(M, out.shortened, s.yield_ / 100, tax, up);
      out.netB = fvLump(s.lump, N, s.yield_ / 100, tax);
    } else {
      ra = payoff(s.balance, s.rate, M + s.monthly, N);
      out.shortened = Math.max(0, N - ra.n);
      out.saved = Math.max(0, base.interest - ra.interest);
      out.up = Math.max(0, M + s.monthly - ra.last);
      out.netA = fvAnnuity(M + s.monthly, out.shortened, s.yield_ / 100, tax, out.up);
      out.netB = fvMonthly(s.monthly, N, s.yield_ / 100, tax);
      out.notes.push('毎月繰上は都度申込が必要です');
    }
    out.full = full || (s.mode === 'lump' && s.lump >= s.balance);
    out.diff = out.netB - out.netA;
    // break-even
    if (s.rate === 0) out.breakEven = 0;
    else {
      var lo = 0, hi = 0.20;
      function d(g) {
        var a, b;
        if (s.mode === 'lump') { a = fvAnnuity(M, out.shortened, g, tax, out.up); b = fvLump(s.lump, N, g, tax); }
        else { a = fvAnnuity(M + s.monthly, out.shortened, g, tax, out.up); b = fvMonthly(s.monthly, N, g, tax); }
        return b - a;
      }
      if (d(hi) < 0) out.breakEven = 20; else if (d(lo) > 0) out.breakEven = 0;
      else { for (var k = 0; k < 60; k++) { var mid = (lo + hi) / 2; if (d(mid) > 0) hi = mid; else lo = mid; } out.breakEven = Math.round((lo + hi) / 2 * 10000) / 100; }
    }
    // guarantee alerts
    if (s.guarantee === 'kikan') {
      if (out.full) out.alerts.push('機関保証: 全額繰上返還のため、保証料の一部が返戻される場合があります（返戻手数料差引後。金額は推定せず、JASSO/JEESで要確認。参考目安）');
      else out.alerts.push('一部繰上のため現時点では返戻されません（将来の完済時に期間短縮分が返戻対象となる可能性）');
    }
    // badge
    var d_ = out.diff;
    if (out.emergency && !out.emergency.ok) {
      out.badge = 'まず生活防衛資金（残り' + Math.round(out.emergency.shortage).toLocaleString('ja-JP') + '円不足）の確保を最優先';
      out.priority = true;
    } else if (d_ > 5000 && s.yield_ > out.breakEven) {
      if (s.rate === 0) out.badge = '無利子（第一種）のため新NISA運用が数理上有利';
      else if (s.rate >= 2.5 && d_ < 150000) out.badge = '数理上は新NISA有利（ただし確実性重視なら繰上返還も有力）';
      else out.badge = '数理上は新NISA（投資）運用が有利';
    } else if (d_ < -5000) out.badge = '繰上返還（確定リターン）が有利';
    else out.badge = 'ほぼ互角（元本保証の確実性を取るなら繰上返還）';
    return out;
  }
  var api = { compute: compute, pmt: pmt, payoff: payoff };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Calc = api;
})(typeof window !== 'undefined' ? window : this);
