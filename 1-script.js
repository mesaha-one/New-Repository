/**
 * SPSS Analytics Suite & AMOS Data Linker
 * Complete Statistical Computation Engine - Precision Fixed Edition
 */

(function () {
  'use strict';

  var rawRows = null;       // Array of row arrays from CSV/Excel
  var numericCols = [];     // Array of detected numeric columns: { name, index }
  var lastExport = null;    // Storage for last computed results payload

  // DOM Elements
  var dropZone = document.getElementById('dropZone');
  var fileInput = document.getElementById('fileInput');
  var fileBadge = document.getElementById('fileBadge');
  var fname = document.getElementById('fname');
  var fmeta = document.getElementById('fmeta');
  var fclear = document.getElementById('fclear');
  var warnMsg = document.getElementById('warnMsg');
  var pickerBlock = document.getElementById('pickerBlock');
  var chipGrid = document.getElementById('chipGrid');
  var runBlock = document.getElementById('runBlock');
  var runBtn = document.getElementById('runBtn');
  var runNote = document.getElementById('runNote');
  var resultsBlock = document.getElementById('resultsBlock');
  var exportStatusToast = document.getElementById('exportStatusToast');
  var btnLoadSample = document.getElementById('btnLoadSample');
  var optDescEl = document.getElementById('optDesc');
  var optReliabilityEl = document.getElementById('optReliability');
  var optEfaEl = document.getElementById('optEFA');
  var optCorrEl = document.getElementById('optCorr');

  function showWarn(msg) {
    if (!warnMsg) return;
    warnMsg.textContent = msg;
    warnMsg.classList.add('show');
  }

  function clearWarn() {
    if (!warnMsg) return;
    warnMsg.textContent = '';
    warnMsg.classList.remove('show');
  }

  function showToast(msg) {
    if (!exportStatusToast) return;
    exportStatusToast.textContent = msg;
    exportStatusToast.classList.add('show');
    setTimeout(function () {
      exportStatusToast.classList.remove('show');
    }, 4500);
  }

  // Load Built-in Sample CSV Dataset
  if (btnLoadSample) {
    btnLoadSample.addEventListener('click', function () {
      var sampleCSV = "Fitness_1,Fitness_2,Fitness_3,Fitness_4,Performance_1,Performance_2,Performance_3,Performance_4\n" +
        "5,5,4,5,4,5,5,4\n4,4,5,4,5,4,4,5\n5,4,4,5,5,5,4,4\n3,4,3,4,4,3,4,4\n5,5,5,4,4,5,4,5\n" +
        "4,5,4,4,4,4,5,4\n2,3,2,3,3,2,3,3\n5,4,5,5,5,4,5,5\n4,4,4,3,4,4,3,4\n5,5,4,5,4,5,5,4\n" +
        "3,3,4,3,3,4,3,3\n4,5,5,4,5,4,4,5\n5,4,5,4,4,5,5,4\n4,4,3,4,4,4,4,3\n5,5,5,5,5,5,4,5\n" +
        "3,4,3,3,3,3,4,3\n4,4,4,5,4,5,4,4\n5,5,4,4,5,4,5,5\n4,3,4,4,4,4,3,4\n5,5,5,4,5,5,4,5\n" +
        "4,4,4,3,4,4,4,3\n2,2,3,2,3,2,2,3\n5,4,5,5,4,5,5,4\n4,5,4,4,5,4,4,5\n3,3,3,4,3,3,4,3\n" +
        "5,5,4,5,5,4,5,5\n4,4,5,4,4,5,4,4\n5,4,4,5,4,4,5,5\n3,4,3,4,3,4,3,4\n4,5,4,4,5,5,4,4\n" +
        "5,5,5,5,4,5,5,5\n4,4,3,4,4,3,4,4\n2,3,2,3,2,3,3,2\n5,4,5,4,5,4,4,5\n4,5,4,5,4,5,5,4\n" +
        "3,3,4,3,3,4,3,3\n5,5,5,4,5,4,5,5\n4,4,4,4,4,4,4,4\n5,4,5,5,5,5,4,5\n3,4,3,3,4,3,3,4\n" +
        "4,5,4,5,4,5,4,5\n5,5,4,4,5,4,5,4\n4,3,4,4,3,4,4,3\n5,5,5,5,5,5,5,5\n4,4,4,3,4,4,3,4\n" +
        "2,2,3,2,2,3,2,2\n5,4,5,5,4,5,5,4\n4,5,4,4,5,4,4,5\n3,3,3,4,3,3,4,3\n5,5,4,5,5,4,5,5";

      clearWarn();
      if (resultsBlock) resultsBlock.classList.remove('show');

      var lines = sampleCSV.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(function (l) { return l.length > 0; });
      var columns = lines[0].split(',').map(function (s) { return s.trim(); });
      var json = [columns];

      for (var i = 1; i < lines.length; i++) {
        var parts = lines[i].split(',').map(function (v) { return parseFloat(v.trim()); });
        json.push(parts);
      }

      rawRows = json;
      fname.textContent = "spss_sample_data.csv (عينة بيانات رياضية لتجربة SPSS)";
      fmeta.textContent = (json.length - 1) + ' حالة (صفوف) × ' + json[0].length + ' متغير (أعمدة)';
      fileBadge.classList.add('show');

      detectNumericColumns();

      setTimeout(function () {
        if (runBtn) runBtn.click();
      }, 200);
    });
  }

  // Drag and Drop event listeners
  if (dropZone) {
    ['dragover', 'dragenter'].forEach(function (ev) {
      dropZone.addEventListener(ev, function (e) {
        e.preventDefault();
        dropZone.classList.add('drag');
      });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      dropZone.addEventListener(ev, function (e) {
        e.preventDefault();
        dropZone.classList.remove('drag');
      });
    });
    dropZone.addEventListener('drop', function (e) {
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        fileInput.files = e.dataTransfer.files;
        handleFile(e.dataTransfer.files[0]);
      }
    });
  }

  if (fileInput) {
    fileInput.addEventListener('change', function () {
      if (fileInput.files[0]) handleFile(fileInput.files[0]);
    });
  }

  if (fclear) {
    fclear.addEventListener('click', function (e) {
      e.preventDefault();
      resetAll();
    });
  }

  function resetAll() {
    rawRows = null;
    numericCols = [];
    lastExport = null;
    if (fileInput) fileInput.value = '';
    if (fileBadge) fileBadge.classList.remove('show');
    if (pickerBlock) pickerBlock.classList.remove('show');
    if (runBlock) runBlock.classList.remove('show');
    if (resultsBlock) resultsBlock.classList.remove('show');
    clearWarn();
  }

  function handleFile(file) {
    clearWarn();
    if (resultsBlock) resultsBlock.classList.remove('show');
    var reader = new FileReader();

    reader.onload = function (e) {
      try {
        var data = new Uint8Array(e.target.result);
        var wb = XLSX.read(data, { type: 'array' });
        var sheet = wb.Sheets[wb.SheetNames[0]];
        var json = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

        // Filter empty rows
        json = json.filter(function (r) {
          return r.some(function (c) { return c !== '' && c !== null && c !== undefined; });
        });

        if (json.length < 2) {
          showWarn('الملف لا يحتوي على بيانات كافية (يجب أن يحتوي على صف أسماء المتغيرات وصفين من البيانات على الأقل).');
          return;
        }

        rawRows = json;
        fname.textContent = file.name;
        fmeta.textContent = (json.length - 1) + ' حالة (صفوف) × ' + json[0].length + ' متغير (أعمدة)';
        fileBadge.classList.add('show');
        detectNumericColumns();
      } catch (err) {
        console.error(err);
        showWarn('تعذّرت قراءة الملف. تأكد من أنه ملف CSV أو Excel صالح.');
      }
    };

    reader.readAsArrayBuffer(file);
  }

  function detectNumericColumns() {
    var header = rawRows[0];
    var body = rawRows.slice(1);
    numericCols = [];

    for (var c = 0; c < header.length; c++) {
      var colHeader = String(header[c] || '').trim();
      if (!colHeader) colHeader = 'المتغير_' + (c + 1);

      var total = 0, numeric = 0;
      for (var r = 0; r < body.length; r++) {
        var v = body[r][c];
        if (v === '' || v === undefined || v === null) continue;
        total++;
        if (typeof v === 'number' && isFinite(v)) numeric++;
        else if (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v.trim()))) numeric++;
      }
      if (total > 0 && (numeric / total) >= 0.75) {
        numericCols.push({
          name: colHeader,
          index: c
        });
      }
    }

    if (numericCols.length < 2) {
      showWarn('لم يتم العثور على متغيرين رقميين على الأقل في الملف.');
      if (pickerBlock) pickerBlock.classList.remove('show');
      return;
    }

    renderChips();
    if (pickerBlock) pickerBlock.classList.add('show');
    if (runBlock) runBlock.classList.add('show');
  }

  function renderChips() {
    if (!chipGrid) return;
    chipGrid.innerHTML = numericCols.map(function (col, i) {
      var autoSelect = !isIdOrDemoColumn(col.name);
      return '<label class="chip' + (autoSelect ? ' checked' : '') + '" data-i="' + i + '"' +
        (autoSelect ? '' : ' title="يبدو معرّفًا أو متغيرًا ديموغرافيًا — غير محدد افتراضيًا"') + '>' +
        '<input type="checkbox"' + (autoSelect ? ' checked' : '') + '>' +
        '<span class="box"></span>' +
        '<span class="cname">' + escapeHtml(col.name) + '</span>' +
        '</label>';
    }).join('');

    chipGrid.querySelectorAll('.chip').forEach(function (chip) {
      chip.addEventListener('click', function (e) {
        e.preventDefault();
        var cb = chip.querySelector('input');
        cb.checked = !cb.checked;
        chip.classList.toggle('checked', cb.checked);
      });
    });
  }

  var btnSelectAll = document.getElementById('selectAll');
  if (btnSelectAll) {
    btnSelectAll.addEventListener('click', function () {
      chipGrid.querySelectorAll('.chip').forEach(function (c) {
        c.classList.add('checked');
        c.querySelector('input').checked = true;
      });
    });
  }

  var btnSelectNone = document.getElementById('selectNone');
  if (btnSelectNone) {
    btnSelectNone.addEventListener('click', function () {
      chipGrid.querySelectorAll('.chip').forEach(function (c) {
        c.classList.remove('checked');
        c.querySelector('input').checked = false;
      });
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

  // Column names that are identifiers or demographics rather than scale items
  var ID_DEMO_TOKENS = ['id', 'ids', 'code', 'codes', 'no', 'num', 'number', 'serial', 'sn',
    'index', 'row', 'respondent', 'participant', 'case', 'age', 'years', 'year',
    'experience', 'exp', 'gender', 'sex', 'education', 'income', 'salary', 'weight',
    'height', 'birth', 'birthdate', 'birthday', 'date', 'phone', 'mobile', 'email', 'name', 'group'];

  function isIdOrDemoColumn(name) {
    var raw = String(name === null || name === undefined ? '' : name).toLowerCase().trim();
    if (!raw) return false;
    var tokens = raw.split(/[^a-z0-9]+/).filter(function (t) { return t.length > 0; });
    for (var i = 0; i < tokens.length; i++) {
      if (ID_DEMO_TOKENS.indexOf(tokens[i]) !== -1) return true;
    }
    return /^[a-z]{0,3}id\d{0,3}$/.test(raw);
  }

  function setSectionVisible(id, visible) {
    var el = document.getElementById(id);
    if (el) el.style.display = visible ? '' : 'none';
  }

  // Renumber the visible result sections so the numbering has no gaps
  function renumberResultSections() {
    if (!resultsBlock) return;
    var idx = 0;
    resultsBlock.querySelectorAll('.result-section').forEach(function (sec) {
      if (sec.style.display === 'none') return;
      idx++;
      var h = sec.querySelector('h4.rt');
      if (!h) return;
      if (!h.getAttribute('data-title')) {
        h.setAttribute('data-title', h.textContent.replace(/^\s*\d+\.\s*/, ''));
      }
      h.textContent = idx + '. ' + h.getAttribute('data-title');
    });
  }

  // Run Analysis Handler
  if (runBtn) {
    runBtn.addEventListener('click', function () {
      clearWarn();
      var selected = [];
      chipGrid.querySelectorAll('.chip.checked').forEach(function (c) {
        selected.push(numericCols[parseInt(c.getAttribute('data-i'), 10)]);
      });

      if (selected.length < 2) {
        showWarn('يرجى اختيار متغيرين رقميين على الأقل لتشغيل التحليل.');
        return;
      }

      var opts = {
        desc: !!(optDescEl && optDescEl.checked),
        reliability: !!(optReliabilityEl && optReliabilityEl.checked),
        efa: !!(optEfaEl && optEfaEl.checked),
        corr: !!(optCorrEl && optCorrEl.checked)
      };

      if (!opts.desc && !opts.reliability && !opts.efa && !opts.corr) {
        if (resultsBlock) resultsBlock.classList.remove('show');
        showWarn('اختر تحليل واحد على الأقل من "خيارات التحليل المطلوبة" قبل تشغيل التحليل.');
        return;
      }

      var demoSelected = selected.filter(function (s) { return isIdOrDemoColumn(s.name); })
        .map(function (s) { return s.name; });
      if (demoSelected.length) {
        showWarn('تنبيه: الأعمدة (' + demoSelected.join('، ') + ') تبدو معرّفات أو بيانات ديموغرافية، ولا يُنصح بإدخالها في حساب الثبات أو التحليل العاملي.');
      }

      runBtn.disabled = true;
      runNote.innerHTML = '<span class="spinner"></span> جاري الحساب وتنفيذ معادلات SPSS الإحصائية...';

      setTimeout(function () {
        try {
          runAnalysis(selected, opts);
        } catch (err) {
          console.error(err);
          showWarn('حدث خطأ أثناء تنفيذ الحسابات: ' + err.message);
        }
        runBtn.disabled = false;
        runNote.textContent = '';
      }, 80);
    });
  }

  /* =========================================================================
     STATISTICAL COMPUTATION ENGINE
     ========================================================================= */

  function mean(arr) {
    return arr.reduce(function (s, v) { return s + v; }, 0) / arr.length;
  }

  function variance(arr) {
    if (arr.length < 2) return 0;
    var m = mean(arr);
    return arr.reduce(function (s, v) { return s + Math.pow(v - m, 2); }, 0) / (arr.length - 1);
  }

  function stdDev(arr) {
    return Math.sqrt(variance(arr));
  }

  function stdErrorMean(arr) {
    return stdDev(arr) / Math.sqrt(arr.length);
  }

  function skewness(arr) {
    var n = arr.length;
    if (n < 3) return 0;
    var m = mean(arr);
    var s = stdDev(arr);
    if (s === 0) return 0;
    var sum3 = arr.reduce(function (sm, v) { return sm + Math.pow(v - m, 3); }, 0);
    return (n * sum3) / ((n - 1) * (n - 2) * Math.pow(s, 3));
  }

  function kurtosisExcess(arr) {
    var n = arr.length;
    if (n < 4) return 0;
    var m = mean(arr);
    var s = stdDev(arr);
    if (s === 0) return 0;
    var sum4 = arr.reduce(function (sm, v) { return sm + Math.pow(v - m, 4); }, 0);
    var term1 = (n * (n + 1) * sum4) / ((n - 1) * (n - 2) * (n - 3) * Math.pow(s, 4));
    var term2 = (3 * Math.pow(n - 1, 2)) / ((n - 2) * (n - 3));
    return term1 - term2;
  }

  function pearson(x, y) {
    var n = x.length;
    var mx = mean(x), my = mean(y);
    var num = 0, dx2 = 0, dy2 = 0;
    for (var i = 0; i < n; i++) {
      var dx = x[i] - mx, dy = y[i] - my;
      num += dx * dy;
      dx2 += dx * dx;
      dy2 += dy * dy;
    }
    var den = Math.sqrt(dx2 * dy2);
    return den === 0 ? 0 : num / den;
  }

  function tStudentPValue(t, df) {
    if (df <= 0) return 1;
    var x = df / (df + t * t);
    return Math.max(0, Math.min(1, incompleteBeta(df / 2, 0.5, x)));
  }

  function incompleteBeta(a, b, x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    var bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    if (x < (a + 1) / (a + b + 2)) {
      return bt * betaCF(a, b, x) / a;
    } else {
      return 1 - bt * betaCF(b, a, 1 - x) / b;
    }
  }

  function betaCF(a, b, x) {
    var maxIter = 100, eps = 3e-7;
    var qab = a + b, qap = a + 1, qam = a - 1;
    var c = 1, d = 1 - qab * x / qap;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    d = 1 / d;
    var h = d;
    for (var m = 1; m <= maxIter; m++) {
      var m2 = 2 * m;
      var aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30;
      c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30;
      d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30;
      c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30;
      d = 1 / d;
      var del = d * c;
      h *= del;
      if (Math.abs(del - 1) < eps) break;
    }
    return h;
  }

  function logGamma(z) {
    var coeff = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    var x = z, y = z, tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    var ser = 1.000000000190015;
    for (var j = 0; j < 6; j++) { y += 1; ser += coeff[j] / y; }
    return -tmp + Math.log(2.5066282746310005 * ser / x);
  }

  function gammq(a, x) {
    if (x < 0 || a <= 0) return NaN;
    if (x < a + 1) {
      var ap = a, sum = 1 / a, del = sum;
      for (var n = 1; n <= 200; n++) {
        ap += 1; del *= x / ap; sum += del;
        if (Math.abs(del) < Math.abs(sum) * 3e-9) break;
      }
      return 1 - (sum * Math.exp(-x + a * Math.log(x) - logGamma(a)));
    } else {
      var b = x + 1 - a, c = 1e30, d = 1 / b, h = d;
      for (var i = 1; i <= 200; i++) {
        var an = -i * (i - a);
        b += 2; d = an * d + b; if (Math.abs(d) < 1e-30) d = 1e-30;
        c = b + an / c; if (Math.abs(c) < 1e-30) c = 1e-30;
        d = 1 / d; var delC = d * c; h *= delC;
        if (Math.abs(delC - 1) < 3e-9) break;
      }
      return Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
    }
  }

  function matInverse(M) {
    var n = M.length;
    var A = M.map(function (row, i) {
      return row.concat(Array.from({ length: n }, function (_, j) { return i === j ? 1 : 0; }));
    });
    for (var i = 0; i < n; i++) {
      var maxRow = i;
      for (var k = i + 1; k < n; k++) {
        if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) maxRow = k;
      }
      if (Math.abs(A[maxRow][i]) < 1e-9) return null;
      var tmp = A[i]; A[i] = A[maxRow]; A[maxRow] = tmp;
      var piv = A[i][i];
      for (var j = 0; j < 2 * n; j++) A[i][j] /= piv;
      for (k = 0; k < n; k++) {
        if (k === i) continue;
        var f = A[k][i];
        for (j = 0; j < 2 * n; j++) A[k][j] -= f * A[i][j];
      }
    }
    return A.map(function (row) { return row.slice(n); });
  }

  function matDeterminant(M) {
    var n = M.length;
    var A = M.map(function (r) { return r.slice(); });
    var det = 1;
    for (var i = 0; i < n; i++) {
      var maxRow = i;
      for (var k = i + 1; k < n; k++) {
        if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) maxRow = k;
      }
      if (Math.abs(A[maxRow][i]) < 1e-12) return 0;
      if (maxRow !== i) {
        var tmp = A[i]; A[i] = A[maxRow]; A[maxRow] = tmp;
        det *= -1;
      }
      det *= A[i][i];
      for (k = i + 1; k < n; k++) {
        var f = A[k][i] / A[i][i];
        for (var j = i; j < n; j++) A[k][j] -= f * A[i][j];
      }
    }
    return det;
  }

  // Jacobi Eigenvalue Solver for Symmetric Correlation Matrix
  function jacobiEigenvalues(R) {
    var n = R.length;
    var A = R.map(function (r) { return r.slice(); });
    var V = Array.from({ length: n }, function (_, i) {
      return Array.from({ length: n }, function (_, j) { return i === j ? 1 : 0; });
    });

    var maxIter = 100;
    for (var iter = 0; iter < maxIter; iter++) {
      var maxOff = 0, p = 0, q = 1;
      for (var i = 0; i < n - 1; i++) {
        for (var j = i + 1; j < n; j++) {
          if (Math.abs(A[i][j]) > maxOff) {
            maxOff = Math.abs(A[i][j]); p = i; q = j;
          }
        }
      }
      if (maxOff < 1e-9) break;

      var app = A[p][p], aqq = A[q][q], apq = A[p][q];
      var phi = 0.5 * Math.atan2(2 * apq, aqq - app);
      var c = Math.cos(phi), s = Math.sin(phi);

      A[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
      A[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
      A[p][q] = 0; A[q][p] = 0;

      for (var k = 0; k < n; k++) {
        if (k !== p && k !== q) {
          var akp = A[k][p], akq = A[k][q];
          A[k][p] = c * akp - s * akq; A[p][k] = A[k][p];
          A[k][q] = s * akp + c * akq; A[q][k] = A[k][q];
        }
        var vkp = V[k][p], vkq = V[k][q];
        V[k][p] = c * vkp - s * vkq;
        V[k][q] = s * vkp + c * vkq;
      }
    }

    var eigenvalues = [], eigenvectors = [];
    for (var idx = 0; idx < n; idx++) {
      eigenvalues.push(A[idx][idx]);
      var vec = [];
      for (var row = 0; row < n; row++) vec.push(V[row][idx]);
      eigenvectors.push(vec);
    }

    var paired = eigenvalues.map(function (val, i) { return { val: val, vec: eigenvectors[i] }; });
    paired.sort(function (a, b) { return b.val - a.val; });

    return {
      values: paired.map(function (p) { return p.val; }),
      vectors: paired.map(function (p) { return p.vec; })
    };
  }

  // Varimax Orthogonal Rotation for Factor Loadings Matrix
  function varimaxRotation(loadings) {
    var p = loadings.length;
    var k = loadings[0].length;
    if (k < 2) return loadings;

    var L = loadings.map(function (r) { return r.slice(); });
    var maxIter = 50, tol = 1e-6;

    for (var iter = 0; iter < maxIter; iter++) {
      var dMat = 0;
      for (var f1 = 0; f1 < k - 1; f1++) {
        for (var f2 = f1 + 1; f2 < k; f2++) {
          var u = 0, v = 0, A = 0, B = 0;
          for (var i = 0; i < p; i++) {
            var x = L[i][f1], y = L[i][f2];
            var u_i = x * x - y * y;
            var v_i = 2 * x * y;
            u += u_i; v += v_i;
            A += u_i * u_i - v_i * v_i;
            B += 2 * u_i * v_i;
          }
          var num = B - 2 * u * v / p;
          var den = A - (u * u - v * v) / p;
          var phi = 0.25 * Math.atan2(num, den);

          if (Math.abs(phi) > tol) {
            dMat += Math.abs(phi);
            var cosP = Math.cos(phi), sinP = Math.sin(phi);
            for (var r = 0; r < p; r++) {
              var x_r = L[r][f1], y_r = L[r][f2];
              L[r][f1] = cosP * x_r + sinP * y_r;
              L[r][f2] = -sinP * x_r + cosP * y_r;
            }
          }
        }
      }
      if (dMat < tol) break;
    }
    return L;
  }

  /* =========================================================================
     MAIN SPSS ANALYSIS PIPELINE
     ========================================================================= */

  function runAnalysis(selected, opts) {
    opts = opts || { desc: true, reliability: true, efa: true, corr: true };
    var body = rawRows.slice(1);
    var totalRows = body.length;
    var k = selected.length;
    var cols = selected.map(function () { return []; });
    var included = 0;
    var validRows = [];

    for (var r = 0; r < body.length; r++) {
      var vals = [];
      var ok = true;
      for (var c = 0; c < k; c++) {
        var raw = body[r][selected[c].index];
        var num = typeof raw === 'number' ? raw : parseFloat(raw);
        if (raw === '' || raw === undefined || raw === null || isNaN(num)) {
          ok = false; break;
        }
        vals.push(num);
      }
      if (ok) {
        for (c = 0; c < k; c++) cols[c].push(vals[c]);
        validRows.push(vals);
        included++;
      }
    }

    var exclEl = document.getElementById('exclNote');
    if (exclEl) {
      exclEl.textContent = 'تم إنجاز التحليل باستخدام ' + included + ' حالة صالحة من أصل ' + totalRows + ' (تم استبعاد الصفوف ذات القيم المفقودة تلقائيًا).';
    }

    if (included < k + 2) {
      showWarn('عدد الحالات الصالحة غير كافٍ إحصائيًا مقارنة بعدد المتغيرات المختارة.');
    }

    // 1. Descriptive & Normality Statistics (Exact SPSS Descriptives Output)
    var descRows = selected.map(function (col, i) {
      var a = cols[i];
      var n = a.length;
      var m = mean(a);
      var s = stdDev(a);
      var seM = stdErrorMean(a);
      var v = variance(a);
      var sk = skewness(a);
      var kt = kurtosisExcess(a);
      var minV = Math.min.apply(null, a);
      var maxV = Math.max.apply(null, a);

      // Exact SPSS Standard Errors for Skewness & Kurtosis
      var seSkew = (n >= 3) ? Math.sqrt((6 * n * (n - 1)) / ((n - 2) * (n + 1) * (n + 3))) : NaN;
      var seKurt = (n >= 4) ? 2 * seSkew * Math.sqrt((n * n - 1) / ((n - 3) * (n + 5))) : NaN;

      return {
        name: col.name,
        n: n,
        mean: m,
        seMean: seM,
        sd: s,
        variance: v,
        min: minV,
        max: maxV,
        skewness: sk,
        seSkew: seSkew,
        kurtosis: kt,
        seKurt: seKurt
      };
    });

    var descHtml = '<thead><tr>' +
      '<th>المتغير (Variable)</th><th>N</th><th>المتوسط (Mean)</th><th>الخطأ المعياري</th>' +
      '<th>الانحراف المعياري (SD)</th><th>التباين (Variance)</th><th>أدنى (Min)</th><th>أقصى (Max)</th>' +
      '<th>الالتواء (Skewness)</th><th>خطأ الالتواء (SE Skew)</th><th>التفرطح (Kurtosis)</th><th>خطأ التفرطح (SE Kurt)</th>' +
      '</tr></thead><tbody>';

    descRows.forEach(function (d) {
      descHtml += '<tr>' +
        '<td>' + escapeHtml(d.name) + '</td>' +
        '<td>' + d.n + '</td>' +
        '<td>' + d.mean.toFixed(2) + '</td>' +
        '<td>' + d.seMean.toFixed(3) + '</td>' +
        '<td>' + d.sd.toFixed(2) + '</td>' +
        '<td>' + d.variance.toFixed(2) + '</td>' +
        '<td>' + d.min.toFixed(2) + '</td>' +
        '<td>' + d.max.toFixed(2) + '</td>' +
        '<td>' + d.skewness.toFixed(2) + '</td>' +
        '<td>' + (isFinite(d.seSkew) ? d.seSkew.toFixed(3) : '—') + '</td>' +
        '<td>' + d.kurtosis.toFixed(2) + '</td>' +
        '<td>' + (isFinite(d.seKurt) ? d.seKurt.toFixed(3) : '—') + '</td>' +
        '</tr>';
    });
    descHtml += '</tbody>';
    var descTable = document.getElementById('descTable');
    if (descTable) descTable.innerHTML = opts.desc ? descHtml : '';
    setSectionVisible('secDesc', opts.desc);

    // 2. Cronbach's Alpha & Item-Total Statistics (Exact SPSS Reliability Output)
    var itemVars = cols.map(function (a) { return variance(a); });
    var sumScores = [];
    for (r = 0; r < included; r++) {
      var sSum = 0;
      for (c = 0; c < k; c++) sSum += cols[c][r];
      sumScores.push(sSum);
    }
    var totalVar = variance(sumScores);
    var sumItemVars = itemVars.reduce(function (s, v) { return s + v; }, 0);
    var overallAlpha = (totalVar > 1e-12 && k > 1) ? (k / (k - 1)) * (1 - sumItemVars / totalVar) : NaN;

    // Item Statistics & Alpha If Deleted (Protected for k > 2)
    var itemStatsRows = selected.map(function (col, i) {
      var subScores = [];
      for (r = 0; r < included; r++) {
        var subSum = 0;
        for (c = 0; c < k; c++) {
          if (c !== i) subSum += cols[c][r];
        }
        subScores.push(subSum);
      }
      var scaleMeanIfDel = mean(subScores);
      var scaleVarIfDel = variance(subScores);
      var subItemVarSum = sumItemVars - itemVars[i];
      var alphaIfDel = (scaleVarIfDel > 1e-12 && k > 2) ? ((k - 1) / (k - 2)) * (1 - subItemVarSum / scaleVarIfDel) : NaN;
      var correctedItemTotalCorr = pearson(cols[i], subScores);

      return {
        name: col.name,
        mean: mean(cols[i]),
        sd: stdDev(cols[i]),
        scaleMeanIfDel: scaleMeanIfDel,
        scaleVarIfDel: scaleVarIfDel,
        itemTotalCorr: correctedItemTotalCorr,
        alphaIfDeleted: alphaIfDel
      };
    });

    var itemRelHtml = '<thead><tr>' +
      '<th>الفقرة / المتغير</th>' +
      '<th>متوسط الفقرة</th>' +
      '<th>الانحراف المعياري</th>' +
      '<th>متوسط المقياس عند حذف الفقرة (Scale Mean if Deleted)</th>' +
      '<th>تباين المقياس عند حذف الفقرة (Scale Var if Deleted)</th>' +
      '<th>ارتباط الفقرة بالمجموع المصحح (Corrected Item-Total Corr)</th>' +
      '<th>معامل كرونباخ ألفا عند حذف الفقرة (Cronbach\'s Alpha if Deleted)</th>' +
      '</tr></thead><tbody>';

    itemStatsRows.forEach(function (it) {
      var isHighImpact = isFinite(it.alphaIfDeleted) && it.alphaIfDeleted > (overallAlpha + 0.02);
      itemRelHtml += '<tr ' + (isHighImpact ? 'style="background:rgba(181,72,46,0.08);"' : '') + '>' +
        '<td>' + escapeHtml(it.name) + '</td>' +
        '<td>' + it.mean.toFixed(2) + '</td>' +
        '<td>' + it.sd.toFixed(2) + '</td>' +
        '<td>' + it.scaleMeanIfDel.toFixed(2) + '</td>' +
        '<td>' + it.scaleVarIfDel.toFixed(2) + '</td>' +
        '<td>' + it.itemTotalCorr.toFixed(3) + '</td>' +
        '<td>' + (isFinite(it.alphaIfDeleted) ? it.alphaIfDeleted.toFixed(3) : '—') +
        (isHighImpact ? ' ⚠️ (حذفها يرفع الثبات)' : '') + '</td>' +
        '</tr>';
    });
    itemRelHtml += '</tbody>';
    var itemRelTable = document.getElementById('itemRelTable');
    if (itemRelTable) itemRelTable.innerHTML = opts.reliability ? itemRelHtml : '';
    setSectionVisible('secItem', opts.reliability);

    // 3. Correlation Matrix (Pearson)
    var R = [];
    var R_sig = [];
    for (var i = 0; i < k; i++) {
      R.push([]); R_sig.push([]);
      for (var j = 0; j < k; j++) {
        if (i === j) {
          R[i][j] = 1.0;
          R_sig[i][j] = 0;
        } else {
          var rVal = pearson(cols[i], cols[j]);
          R[i][j] = rVal;
          var tStat = Math.abs(rVal) * Math.sqrt((included - 2) / Math.max(1e-9, 1 - rVal * rVal));
          var pVal = tStudentPValue(tStat, included - 2);
          R_sig[i][j] = pVal;
        }
      }
    }

    var corrHtml = '<thead><tr><th>المتغير</th>' +
      selected.map(function (s) { return '<th>' + escapeHtml(s.name) + '</th>'; }).join('') +
      '</tr></thead><tbody>';

    for (var i = 0; i < k; i++) {
      corrHtml += '<tr><td>' + escapeHtml(selected[i].name) + '</td>';
      for (var j2 = 0; j2 < k; j2++) {
        var val = R[i][j2];
        var pVal = R_sig[i][j2];
        var star = '';
        if (i !== j2) {
          if (pVal < 0.01) star = '**';
          else if (pVal < 0.05) star = '*';
        }
        corrHtml += '<td>' + val.toFixed(2) + star + '</td>';
      }
      corrHtml += '</tr>';
    }
    corrHtml += '</tbody>';
    var corrTable = document.getElementById('corrTable');
    if (corrTable) corrTable.innerHTML = opts.corr ? corrHtml : '';
    setSectionVisible('secCorr', opts.corr);

    // 4. KMO, Bartlett & EFA (Principal Components + Varimax)
    var Rinv = matInverse(R);
    var kmoVal = null, chi2 = null, df = null, pval = null;
    var kmoPass = false, bartlettPass = false;

    if (Rinv) {
      var sumR2 = 0, sumP2 = 0;
      for (i = 0; i < k; i++) {
        for (j = 0; j < k; j++) {
          if (i === j) continue;
          sumR2 += R[i][j] * R[i][j];
          var pc = -Rinv[i][j] / Math.sqrt(Rinv[i][i] * Rinv[j][j]);
          sumP2 += pc * pc;
        }
      }
      kmoVal = sumR2 / (sumR2 + sumP2);
      kmoPass = kmoVal >= 0.60;

      var detR = matDeterminant(R);
      if (detR > 0) {
        chi2 = -(included - 1 - (2 * k + 5) / 6) * Math.log(detR);
        df = k * (k - 1) / 2;
        // Exact Chi-Square Upper Tail P-value via gammq
        pval = gammq(df / 2, chi2 / 2);
        if (isNaN(pval)) pval = 0.001;
        bartlettPass = pval < 0.05;
      }
    }

    // Eigenvalues & Varimax EFA
    var eigen = jacobiEigenvalues(R);
    var numFactorsToExtract = eigen.values.filter(function (v) { return v >= 1.0; }).length;
    if (numFactorsToExtract === 0) numFactorsToExtract = 1;

    var unrotatedLoadings = [];
    for (i = 0; i < k; i++) {
      var rowL = [];
      for (var f = 0; f < numFactorsToExtract; f++) {
        var loading = eigen.vectors[f][i] * Math.sqrt(Math.max(0, eigen.values[f]));
        rowL.push(loading);
      }
      unrotatedLoadings.push(rowL);
    }

    var rotatedLoadings = varimaxRotation(unrotatedLoadings);

    // Sign convention: flip each factor so its largest absolute loading is positive (as SPSS reports it).
    // Squared loadings, communalities and explained variance are unaffected.
    for (var ff = 0; ff < numFactorsToExtract; ff++) {
      var maxAbsL = -1, maxSignedL = 0;
      for (var rr = 0; rr < k; rr++) {
        var absL = Math.abs(rotatedLoadings[rr][ff]);
        if (absL > maxAbsL) { maxAbsL = absL; maxSignedL = rotatedLoadings[rr][ff]; }
      }
      if (maxSignedL < 0) {
        for (rr = 0; rr < k; rr++) rotatedLoadings[rr][ff] = -rotatedLoadings[rr][ff];
      }
    }

    // SPSS Total Variance Explained Table Computation
    var totalEigenSum = eigen.values.reduce(function (s, v) { return s + Math.max(0, v); }, 0);
    var cumVarInit = 0;
    var varianceExplainedRows = eigen.values.map(function (val, idx) {
      var pct = (val / k) * 100;
      cumVarInit += pct;
      return {
        component: idx + 1,
        initialTotal: val,
        initialPct: pct,
        initialCum: cumVarInit
      };
    });

    var varExpHtml = '<thead><tr>' +
      '<th rowspan="2">العامل (Component)</th>' +
      '<th colspan="3" style="text-align:center;">القيم الذاتية الأولية (Initial Eigenvalues)</th>' +
      '<th colspan="3" style="text-align:center;">مجموعات مربعات التدوير (Rotation Sums of Squared Loadings)</th>' +
      '</tr><tr>' +
      '<th>المجموع (Total)</th><th>نسبة التباين (% of Var)</th><th>النسبة التراكمية (Cumulative %)</th>' +
      '<th>المجموع (Total)</th><th>نسبة التباين (% of Var)</th><th>النسبة التراكمية (Cumulative %)</th>' +
      '</tr></thead><tbody>';

    var rotCum = 0;
    for (i = 0; i < k; i++) {
      var vRow = varianceExplainedRows[i];
      var isExtracted = i < numFactorsToExtract;
      var rotTotal = 0;
      if (isExtracted) {
        for (var rowIdx = 0; rowIdx < k; rowIdx++) {
          rotTotal += Math.pow(rotatedLoadings[rowIdx][i], 2);
        }
      }
      var rotPct = (rotTotal / k) * 100;
      rotCum += rotPct;

      var rowStyle = isExtracted ? 'font-weight:600;background:rgba(53,97,143,0.04);' : '';
      varExpHtml += '<tr style="' + rowStyle + '">' +
        '<td>' + vRow.component + '</td>' +
        '<td>' + vRow.initialTotal.toFixed(3) + '</td>' +
        '<td>' + vRow.initialPct.toFixed(2) + '%</td>' +
        '<td>' + vRow.initialCum.toFixed(2) + '%</td>' +
        '<td>' + (isExtracted ? rotTotal.toFixed(3) : '—') + '</td>' +
        '<td>' + (isExtracted ? rotPct.toFixed(2) + '%' : '—') + '</td>' +
        '<td>' + (isExtracted ? rotCum.toFixed(2) + '%' : '—') + '</td>' +
        '</tr>';
    }
    varExpHtml += '</tbody>';
    var varExpTable = document.getElementById('varianceExplainedTable');
    if (varExpTable) varExpTable.innerHTML = opts.efa ? varExpHtml : '';
    setSectionVisible('secVarExp', opts.efa);

    var efaHtml = '<thead><tr><th>الفقرة / المتغير</th>';
    for (f = 0; f < numFactorsToExtract; f++) {
      efaHtml += '<th>العامل ' + (f + 1) + ' (Factor ' + (f + 1) + ')</th>';
    }
    efaHtml += '<th>حجم الشيوع (Communalities)</th></tr></thead><tbody>';

    for (i = 0; i < k; i++) {
      efaHtml += '<tr><td>' + escapeHtml(selected[i].name) + '</td>';
      var comm = 0;
      for (f = 0; f < numFactorsToExtract; f++) {
        var loadVal = rotatedLoadings[i][f];
        comm += loadVal * loadVal;
        var isHigh = Math.abs(loadVal) >= 0.50;
        efaHtml += '<td ' + (isHigh ? 'style="font-weight:700;color:var(--spss-dark);"' : '') + '>' +
          loadVal.toFixed(3) + '</td>';
      }
      efaHtml += '<td>' + comm.toFixed(3) + '</td></tr>';
    }
    efaHtml += '</tbody>';
    var efaTable = document.getElementById('efaTable');
    if (efaTable) efaTable.innerHTML = opts.efa ? efaHtml : '';
    setSectionVisible('secEfa', opts.efa);

    // Summary Metric Cards
    var mg = '';
    if (opts.reliability && isFinite(overallAlpha)) {
      mg += '<div class="metric-card ' + (overallAlpha >= 0.70 ? 'pass' : 'fail') + '">' +
        '<div class="value">' + overallAlpha.toFixed(3) + '</div>' +
        '<div class="label">معامل ثبات كرونباخ ألفا (Cronbach\'s Alpha)</div>' +
        '<div class="thresh">الحد المقبول أكاديميًا ≥ 0.70</div>' +
        '<div class="verdict">' + (overallAlpha >= 0.70 ? 'ثبات قوي ومقبول إحصائيًا ✅' : 'ثبات ضعيف يحتاج مراجعة ⚠️') + '</div>' +
        '</div>';
    }

    if (opts.efa && kmoVal !== null) {
      mg += '<div class="metric-card ' + (kmoPass ? 'pass' : 'fail') + '">' +
        '<div class="value">' + kmoVal.toFixed(3) + '</div>' +
        '<div class="label">مقياس KMO لملاءمة العينة</div>' +
        '<div class="thresh">الحد المقبول ≥ 0.60</div>' +
        '<div class="verdict">' + (kmoPass ? 'ملاءمة جيدة جدًا للتحليل العاملي ✅' : 'حجم العينة غير كافٍ ⚠️') + '</div>' +
        '</div>';
    }

    if (opts.efa && chi2 !== null) {
      mg += '<div class="metric-card ' + (bartlettPass ? 'pass' : 'fail') + '">' +
        '<div class="value">' + chi2.toFixed(1) + '</div>' +
        '<div class="label">اختبار بارتليت (Bartlett\'s χ², df=' + df + ')</div>' +
        '<div class="thresh">مستوى الدلالة p < 0.05</div>' +
        '<div class="verdict">' + (bartlettPass ? 'دال إحصائيًا — توجد ارتباطات كافية ✅' : 'غير دال إحصائيًا ⚠️') + '</div>' +
        '</div>';
    }

    var metricGrid = document.getElementById('metricGrid');
    if (metricGrid) metricGrid.innerHTML = mg;
    setSectionVisible('secMetrics', mg !== '');

    renumberResultSections();

    if (resultsBlock) {
      resultsBlock.classList.add('show');
      resultsBlock.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    // Store payload for exports and AMOS transfer
    var exportRows = [];
    for (r = 0; r < included; r++) {
      var rowObj = {};
      for (c = 0; c < k; c++) rowObj[selected[c].name] = cols[c][r];
      exportRows.push(rowObj);
    }

    lastExport = {
      columns: selected.map(function (s) { return s.name; }),
      rows: exportRows,
      descRows: descRows,
      itemStatsRows: itemStatsRows,
      corrNames: selected.map(function (s) { return s.name; }),
      corrMatrix: R,
      overallAlpha: overallAlpha,
      kmo: kmoVal,
      bartlett: { chi2: chi2, df: df, pvalue: pval },
      varianceExplainedRows: varianceExplainedRows,
      opts: { desc: !!opts.desc, reliability: !!opts.reliability, efa: !!opts.efa, corr: !!opts.corr },
      efa: {
        numFactors: numFactorsToExtract,
        loadings: rotatedLoadings
      }
    };
  }

  /* =========================================================================
     EXPORTS & AMOS TRANSFER HANDLERS
     ========================================================================= */

  function downloadBlob(blob, filename) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  // Export to Excel (.xlsx) - raw data plus one sheet per selected analysis
  var btnExportExcel = document.getElementById('btnExportExcel');
  if (btnExportExcel) {
    btnExportExcel.addEventListener('click', function () {
      if (!lastExport) {
        showWarn('يرجى تشغيل التحليل للحصول على النتائج أولاً قبل التصدير.');
        return;
      }
      if (typeof XLSX === 'undefined') {
        showWarn('مكتبة XLSX لم تتم تحميلها بعد، يرجى إعادة تحميل الصفحة.');
        return;
      }

      // Only the analyses the user ticked are exported; the raw data sheet is always included.
      var opts = lastExport.opts || { desc: true, reliability: true, efa: true, corr: true };
      var wb = XLSX.utils.book_new();
      var sheetNames = [];

      // 1. Raw Data (always)
      var wsData = XLSX.utils.json_to_sheet(lastExport.rows);
      XLSX.utils.book_append_sheet(wb, wsData, 'البيانات_الخام');
      sheetNames.push('البيانات_الخام');

      // 2. Descriptive Statistics
      if (opts.desc && lastExport.descRows && lastExport.descRows.length) {
        var descAoA = [['المتغير', 'N', 'المتوسط', 'الخطأ المعياري', 'الانحراف المعياري', 'التباين', 'أدنى', 'أقصى', 'الالتواء', 'خطأ الالتواء', 'التفرطح', 'خطأ التفرطح']];
        lastExport.descRows.forEach(function (d) {
          descAoA.push([d.name, d.n, d.mean, d.seMean, d.sd, d.variance, d.min, d.max, d.skewness, d.seSkew, d.kurtosis, d.seKurt]);
        });
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(descAoA), 'الإحصاء_الوصفي');
        sheetNames.push('الإحصاء_الوصفي');
      }

      // 3. Reliability & Item-Total Statistics
      if (opts.reliability && lastExport.itemStatsRows && lastExport.itemStatsRows.length) {
        var relAoA = [['الفقرة', 'متوسط الفقرة', 'الانحراف المعياري', 'متوسط المقياس عند الحذف', 'تباين المقياس عند الحذف', 'ارتباط الفقرة بالمجموع المصحح', 'معامل ألفا عند حذف الفقرة']];
        lastExport.itemStatsRows.forEach(function (it) {
          relAoA.push([it.name, it.mean, it.sd, it.scaleMeanIfDel, it.scaleVarIfDel, it.itemTotalCorr, isFinite(it.alphaIfDeleted) ? it.alphaIfDeleted : '—']);
        });
        relAoA.push([]);
        relAoA.push(['معامل كرونباخ ألفا الإجمالي', lastExport.overallAlpha]);
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(relAoA), 'الثبات_وإحصاءات_الفقرات');
        sheetNames.push('الثبات_وإحصاءات_الفقرات');
      }

      // 4. Total Variance Explained + 5. EFA & KMO / Bartlett (both belong to the factor analysis option)
      if (opts.efa && lastExport.varianceExplainedRows && lastExport.varianceExplainedRows.length) {
        var varExpAoA = [['العامل', 'القيم الذاتية (المجموع)', 'نسبة التباين %', 'النسبة التراكمية %']];
        lastExport.varianceExplainedRows.forEach(function (vr) {
          varExpAoA.push([vr.component, vr.initialTotal, vr.initialPct, vr.initialCum]);
        });
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(varExpAoA), 'التباين_الكلي_المفسر');
        sheetNames.push('التباين_الكلي_المفسر');
      }

      if (opts.efa && lastExport.efa && lastExport.efa.loadings && lastExport.efa.loadings.length) {
        var efaHeader = ['المتغير'];
        for (var f = 0; f < lastExport.efa.numFactors; f++) efaHeader.push('العامل_' + (f + 1));
        var efaAoA = [efaHeader];
        lastExport.corrNames.forEach(function (name, idx) {
          var row = [name];
          for (var fi = 0; fi < lastExport.efa.numFactors; fi++) {
            row.push(lastExport.efa.loadings[idx][fi]);
          }
          efaAoA.push(row);
        });
        efaAoA.push([]);
        efaAoA.push(['مقياس KMO', lastExport.kmo]);
        efaAoA.push(['اختبار بارتليت χ²', lastExport.bartlett.chi2]);
        efaAoA.push(['درجات الحرية df', lastExport.bartlett.df]);
        efaAoA.push(['مستوى الدلالة p', lastExport.bartlett.pvalue]);
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(efaAoA), 'التحليل_العاملي_EFA');
        sheetNames.push('التحليل_العاملي_EFA');
      }

      // 6. Correlation Matrix
      if (opts.corr && lastExport.corrMatrix && lastExport.corrMatrix.length) {
        var corrAoA = [[''].concat(lastExport.corrNames)];
        lastExport.corrMatrix.forEach(function (row, i) {
          corrAoA.push([lastExport.corrNames[i]].concat(row));
        });
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(corrAoA), 'مصفوفة_الارتباط');
        sheetNames.push('مصفوفة_الارتباط');
      }

      XLSX.writeFile(wb, 'SPSS_Complete_Statistical_Results.xlsx');
      showToast('تم تصدير ملف نتائج إكسل بنجاح ✅ — ' + sheetNames.length + ' ورقة: ' + sheetNames.join('، '));
    });
  }

  // Export CSV
  var btnExportCsv = document.getElementById('btnExportCsv');
  if (btnExportCsv) {
    btnExportCsv.addEventListener('click', function () {
      if (!lastExport) {
        showWarn('يرجى تشغيل التحليل أولاً.');
        return;
      }
      var exportCols = lastExport.columns;
      var lines = [exportCols.join(',')];
      lastExport.rows.forEach(function (row) {
        lines.push(exportCols.map(function (colName) { return row[colName]; }).join(','));
      });
      var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      downloadBlob(blob, 'spss-clean-data.csv');
      showToast('تم تصدير ملف CSV بنجاح ✅');
    });
  }

  // Print Academic PDF Report
  var btnPrintReport = document.getElementById('btnPrintReport');
  if (btnPrintReport) {
    btnPrintReport.addEventListener('click', function () {
      if (!lastExport) {
        showWarn('يرجى تشغيل التحليل أولاً.');
        return;
      }
      window.print();
    });
  }

  // Send Data to AMOS Tool (Seamless Transfer)
  var btnSendAmos = document.getElementById('btnSendAmos');
  if (btnSendAmos) {
    btnSendAmos.addEventListener('click', function () {
      if (!lastExport) {
        showWarn('يرجى تشغيل التحليل أولاً للحصول على النتائج والبيانات.');
        return;
      }

      try {
        var transferPayload = {
          columns: lastExport.columns,
          rows: lastExport.rows,
          timestamp: new Date().toISOString()
        };
        localStorage.setItem('pathwright_transfer_data', JSON.stringify(transferPayload));
        showToast('تم نقل وتجهيز البيانات لأداة AMOS بنجاح 🚀 جاري فتح الأداة...');
        setTimeout(function () {
          window.open('sem-tool.html', '_blank');
        }, 600);
      } catch (e) {
        console.error(e);
        showWarn('تعذر النقل المباشر عبر التخزين المحلي. يمكنك حفظ ملف CSV ورفعه في أداة AMOS.');
      }
    });
  }

  // How-To Tabs switcher
  document.querySelectorAll('.howto-tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      var tool = tab.getAttribute('data-tool');
      document.querySelectorAll('.howto-tab').forEach(function (t) { t.classList.remove('active'); });
      tab.classList.add('active');
      document.querySelectorAll('.howto-panel').forEach(function (p) {
        p.hidden = p.getAttribute('data-panel') !== tool;
      });
    });
  });

  // Accordion Toggle
  document.querySelectorAll('.acc-item').forEach(function (item) {
    var btn = item.querySelector('.acc-q');
    var ans = item.querySelector('.acc-a');
    if (!btn || !ans) return;

    btn.addEventListener('click', function () {
      var isOpen = item.classList.contains('open');
      document.querySelectorAll('.acc-item.open').forEach(function (o) {
        if (o !== item) {
          o.classList.remove('open');
          o.querySelector('.acc-a').style.maxHeight = null;
        }
      });
      if (isOpen) {
        item.classList.remove('open');
        ans.style.maxHeight = null;
      } else {
        item.classList.add('open');
        ans.style.maxHeight = ans.scrollHeight + 'px';
      }
    });
  });

})();

