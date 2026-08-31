/**
 * AMOS Pathwright Engine
 * Full SEM RAM Specification, Maximum Likelihood Optimization,
 * Fit Indices, Squared Multiple Correlations (R²), Auto Model Generator,
 * and Full Touch/Mobile Screen Compatibility.
 */

(function () {
  'use strict';

  // Global Engine State
  var state = {
    nodes: [],      // { id, name, type:'observed'|'latent', x, y, column }
    edges: [],      // { id, type:'path'|'cov', from, to, fixed:boolean, fixedValue:number }
    nodeSeq: 1,
    edgeSeq: 1,
    mode: 'select',
    pendingFrom: null,
    data: null,     // { columns: [...], rows: [{ col: val, ... }] }
    results: null,
    drag: null
  };

  var svg = document.getElementById('canvas');
  var SVG_NS = 'http://www.w3.org/2000/svg';

  function createSvgEl(tag, attrs, parent) {
    var e = document.createElementNS(SVG_NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  /* =========================================================================
     DATA LOADING & AUTO-IMPORT
     ========================================================================= */

  function setData(parsed) {
    state.data = parsed;
    var statusEl = document.getElementById('dataStatus');
    if (statusEl) {
      statusEl.textContent = parsed
        ? parsed.rows.length + ' حالة × ' + parsed.columns.length + ' متغير'
        : 'لا توجد بيانات محمّلة';
    }
    renderColList();
  }

  function renderColList() {
    var ul = document.getElementById('colList');
    if (!ul) return;
    ul.innerHTML = '';
    if (!state.data) return;

    var usedCols = new Set(
      state.nodes
        .filter(function (n) { return n.type === 'observed' && n.column; })
        .map(function (n) { return n.column; })
    );

    state.data.columns.forEach(function (c) {
      var li = document.createElement('li');
      li.textContent = c;
      if (usedCols.has(c)) li.classList.add('used');
      ul.appendChild(li);
    });
  }

  // Parse CSV
  function parseCSV(text) {
    var lines = text.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(function (l) { return l.length > 0; });
    if (lines.length < 2) return null;
    var columns = lines[0].split(',').map(function (s) { return s.trim(); });
    var rows = [];
    for (var i = 1; i < lines.length; i++) {
      var parts = lines[i].split(',');
      var row = {};
      columns.forEach(function (c, idx) {
        var v = parts[idx] === undefined ? '' : parts[idx].trim();
        var num = parseFloat(v);
        row[c] = (v === '' || isNaN(num)) ? null : num;
      });
      rows.push(row);
    }
    return { columns: columns, rows: rows };
  }

  // File Upload Handler (.csv, .xlsx, .xls)
  var fileInput = document.getElementById('fileInput');
  if (fileInput) {
    fileInput.addEventListener('change', function (e) {
      var f = e.target.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function (evt) {
        try {
          var data = new Uint8Array(evt.target.result);
          var wb = XLSX.read(data, { type: 'array' });
          var sheet = wb.Sheets[wb.SheetNames[0]];
          var json = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
          json = json.filter(function (r) { return r.some(function (c) { return c !== '' && c !== null; }); });

          if (json.length < 2) { alert('الملف لا يحتوي بيانات كافية.'); return; }

          var columns = json[0].map(function (c, idx) {
            var colStr = String(c).trim();
            return colStr ? colStr : ('المتغير_' + (idx + 1));
          });

          var rows = [];
          for (var i = 1; i < json.length; i++) {
            var rowObj = {};
            columns.forEach(function (col, idx) {
              var val = json[i][idx];
              var num = typeof val === 'number' ? val : parseFloat(val);
              rowObj[col] = (val === '' || val === null || isNaN(num)) ? null : num;
            });
            rows.push(rowObj);
          }
          setData({ columns: columns, rows: rows });
        } catch (err) {
          alert('تعذرت قراءة الملف. يرجى اختيار ملف CSV أو Excel صالح.');
        }
      };
      reader.readAsArrayBuffer(f);
    });
  }

  var btnParsePaste = document.getElementById('btnParsePaste');
  if (btnParsePaste) {
    btnParsePaste.addEventListener('click', function () {
      var txt = document.getElementById('csvPaste').value;
      var parsed = parseCSV(txt);
      if (!parsed) { alert('يرجى لصق بيانات CSV صحيحة.'); return; }
      setData(parsed);
    });
  }

  // Auto-Import from SPSS Page via LocalStorage
  (function checkAutoImport() {
    try {
      var raw = localStorage.getItem('pathwright_transfer_data');
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.columns) && Array.isArray(parsed.rows)) {
        setData(parsed);
        var statusLine = document.getElementById('statusLine');
        if (statusLine) {
          statusLine.textContent = '✅ تم استيراد ' + parsed.rows.length + ' حالة و ' + parsed.columns.length + ' متغير تلقائيًا من صفحة SPSS.';
        }
      }
      localStorage.removeItem('pathwright_transfer_data');
    } catch (e) { /* Ignore */ }
  })();

  /* =========================================================================
     AUTO MODEL GENERATOR (1-Click Auto-CFA)
     ========================================================================= */

  var btnAutoGenerate = document.getElementById('btnAutoGenerate');
  if (btnAutoGenerate) {
    btnAutoGenerate.addEventListener('click', function () {
      if (!state.data || !state.data.columns.length) {
        alert('يرجى رفع أو استيراد ملف بيانات أولاً لبناء النموذج التلقائي.');
        return;
      }

      var cols = state.data.columns;
      state.nodes = [];
      state.edges = [];
      state.nodeSeq = 1;
      state.edgeSeq = 1;
      state.results = null;

      var numCols = cols.length;
      var numFactors = numCols >= 6 ? Math.min(3, Math.floor(numCols / 3)) : 1;
      var itemsPerFactor = Math.ceil(numCols / numFactors);

      var latentNodes = [];
      for (var f = 0; f < numFactors; f++) {
        var lNode = {
          id: 'n' + state.nodeSeq++,
          name: 'F' + (f + 1),
          type: 'latent',
          x: 180,
          y: 110 + f * 170,
          column: null
        };
        state.nodes.push(lNode);
        latentNodes.push(lNode);
      }

      var colIdx = 0;
      latentNodes.forEach(function (lNode) {
        var countForThisFactor = 0;
        while (colIdx < numCols && countForThisFactor < itemsPerFactor) {
          var colName = cols[colIdx];
          var obsNode = {
            id: 'n' + state.nodeSeq++,
            name: colName,
            type: 'observed',
            x: 430,
            y: lNode.y - 45 + countForThisFactor * 55,
            column: colName
          };
          state.nodes.push(obsNode);

          var isMarker = (countForThisFactor === 0);
          state.edges.push({
            id: 'e' + state.edgeSeq++,
            type: 'path',
            from: lNode.id,
            to: obsNode.id,
            fixed: isMarker,
            fixedValue: 1
          });

          colIdx++;
          countForThisFactor++;
        }
      });

      // Add Covariance between Latent Factors if > 1
      for (var i = 0; i < latentNodes.length - 1; i++) {
        for (var j = i + 1; j < latentNodes.length; j++) {
          state.edges.push({
            id: 'e' + state.edgeSeq++,
            type: 'cov',
            from: latentNodes[i].id,
            to: latentNodes[j].id,
            fixed: false,
            fixedValue: 0
          });
        }
      }

      renderColList();
      draw();

      var statusLine = document.getElementById('statusLine');
      if (statusLine) {
        statusLine.textContent = '⚡ تم إنشاء نموذج القياس (CFA) التلقائي بنجاح! اضغط على "تشغيل التحليل (SEM)" لاستخراج النتائج.';
      }
    });
  }

  /* =========================================================================
     CANVAS CONTROLS & TOUCH DRAWING ENGINE
     ========================================================================= */

  function setMode(m) {
    state.mode = m;
    state.pendingFrom = null;
    document.querySelectorAll('.canvas-toolbar button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.mode === m);
    });
    var labels = {
      select: 'تحريك / تحديد',
      observed: 'إضافة متغيّر ظاهر — انقر على اللوحة',
      latent: 'إضافة متغيّر كامن — انقر على اللوحة',
      path: 'رسم مسار انحداري — انقر المصدر ثم الهدف',
      cov: 'رسم تغاير — انقر عنصرين',
      delete: 'حذف — انقر العنصر لحذفه'
    };
    var hintEl = document.getElementById('modeHint');
    if (hintEl) hintEl.textContent = 'الوضع الحالي: ' + labels[m];
  }

  document.querySelectorAll('.canvas-toolbar button').forEach(function (b) {
    b.addEventListener('click', function () { setMode(b.dataset.mode); });
  });

  var tObs = document.getElementById('toolObserved'); if (tObs) tObs.addEventListener('click', function () { setMode('observed'); });
  var tLat = document.getElementById('toolLatent'); if (tLat) tLat.addEventListener('click', function () { setMode('latent'); });
  var tPath = document.getElementById('toolPath'); if (tPath) tPath.addEventListener('click', function () { setMode('path'); });
  var tCov = document.getElementById('toolCov'); if (tCov) tCov.addEventListener('click', function () { setMode('cov'); });
  var tSel = document.getElementById('toolSelect'); if (tSel) tSel.addEventListener('click', function () { setMode('select'); });
  var tDel = document.getElementById('toolDelete'); if (tDel) tDel.addEventListener('click', function () { setMode('delete'); });

  function addNode(type, x, y) {
    var name, column = null;
    if (type === 'observed') {
      if (state.data && state.data.columns.length) {
        column = prompt('اختر اسم المتغير من الملف:\n' + state.data.columns.join(', '));
      } else {
        column = prompt('اكتب اسم المتغيّر الظاهر:');
      }
      if (!column) return;
      name = column;
    } else {
      name = prompt('اكتب اسم المتغيّر الكامن:', 'F' + state.nodeSeq);
      if (!name) return;
    }

    var node = {
      id: 'n' + state.nodeSeq++,
      name: name,
      type: type,
      x: x,
      y: y,
      column: type === 'observed' ? column : null
    };
    state.nodes.push(node);
    renderColList();
    draw();
  }

  function nodeAt(x, y) {
    return state.nodes.find(function (n) {
      var w = n.type === 'observed' ? 50 : 52, h = 30;
      return Math.abs(x - n.x) < w && Math.abs(y - n.y) < h;
    });
  }

  function edgeIdAt(x, y) {
    var best = null, bestD = 18;
    state.edges.forEach(function (e) {
      var a = state.nodes.find(function (n) { return n.id === e.from; });
      var b = state.nodes.find(function (n) { return n.id === e.to; });
      if (!a || !b) return;
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - (e.type === 'cov' ? 30 : 0);
      var d = Math.hypot(mx - x, my - y);
      if (d < bestD) { bestD = d; best = e.id; }
    });
    return best;
  }

  function getCanvasCoords(e) {
    var rect = svg.getBoundingClientRect();
    var clientX = e.clientX, clientY = e.clientY;
    if (e.touches && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    }
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  }

  if (svg) {
    svg.addEventListener('click', function (e) {
      if (state.drag) return;
      var coords = getCanvasCoords(e);
      var hitNode = nodeAt(coords.x, coords.y);

      if (state.mode === 'observed' && !hitNode) { addNode('observed', coords.x, coords.y); return; }
      if (state.mode === 'latent' && !hitNode) { addNode('latent', coords.x, coords.y); return; }

      if (state.mode === 'path' || state.mode === 'cov') {
        if (!hitNode) return;
        if (!state.pendingFrom) { state.pendingFrom = hitNode.id; draw(); return; }
        if (state.pendingFrom === hitNode.id) { state.pendingFrom = null; draw(); return; }

        var from = state.pendingFrom, to = hitNode.id;
        if (state.mode === 'path') {
          var isMarker = state.nodes.find(function (n) { return n.id === from; }).type === 'latent' &&
            !state.edges.some(function (ed) { return ed.type === 'path' && ed.from === from; });
          state.edges.push({
            id: 'e' + state.edgeSeq++,
            type: 'path',
            from: from,
            to: to,
            fixed: isMarker,
            fixedValue: 1
          });
        } else {
          state.edges.push({
            id: 'e' + state.edgeSeq++,
            type: 'cov',
            from: from,
            to: to,
            fixed: false,
            fixedValue: 0
          });
        }
        state.pendingFrom = null;
        draw();
        return;
      }

      if (state.mode === 'delete') {
        if (hitNode) {
          state.nodes = state.nodes.filter(function (n) { return n.id !== hitNode.id; });
          state.edges = state.edges.filter(function (ed) { return ed.from !== hitNode.id && ed.to !== hitNode.id; });
          renderColList(); draw(); return;
        }
        var eid = edgeIdAt(coords.x, coords.y);
        if (eid) {
          state.edges = state.edges.filter(function (ed) { return ed.id !== eid; });
          draw(); return;
        }
      }

      if (state.mode === 'select') {
        var edgeId = edgeIdAt(coords.x, coords.y);
        if (edgeId) {
          var edge = state.edges.find(function (ed) { return ed.id === edgeId; });
          if (edge && edge.type === 'path') {
            var v = prompt('قيمة ثابتة للمسار؟ اكتب رقمًا لتثبيته (مثل 1.0)، أو اتركه فارغًا ليكون معلماً حراً يُقدَّر:', edge.fixed ? String(edge.fixedValue) : '');
            if (v === null) return;
            if (v.trim() === '') { edge.fixed = false; } else { edge.fixed = true; edge.fixedValue = parseFloat(v) || 0; }
            draw();
          }
        }
      }
    });

    // Mouse & Touch Dragging Handlers for Mobile & Desktop
    var dragMoved = false;

    var startDrag = function (e) {
      if (state.mode !== 'select') return;
      var coords = getCanvasCoords(e);
      var hit = nodeAt(coords.x, coords.y);
      if (hit) {
        state.drag = { id: hit.id, dx: coords.x - hit.x, dy: coords.y - hit.y };
        dragMoved = false;
      }
    };

    var moveDrag = function (e) {
      if (!state.drag) return;
      if (e.cancelable) e.preventDefault();
      dragMoved = true;
      var coords = getCanvasCoords(e);
      var n = state.nodes.find(function (node) { return node.id === state.drag.id; });
      if (n) { n.x = coords.x - state.drag.dx; n.y = coords.y - state.drag.dy; draw(); }
    };

    var endDrag = function () {
      if (state.drag && dragMoved) {
        // suppress the click that follows touchend after a drag
        var suppressClick = function (ev) { ev.stopPropagation(); ev.preventDefault(); };
        svg.addEventListener('click', suppressClick, { capture: true, once: true });
        setTimeout(function () { svg.removeEventListener('click', suppressClick, true); }, 300);
      }
      state.drag = null;
      dragMoved = false;
    };

    svg.addEventListener('mousedown', startDrag);
    svg.addEventListener('mousemove', moveDrag);

    svg.addEventListener('touchstart', function (e) { startDrag(e); }, { passive: true });
    svg.addEventListener('touchmove', function (e) { moveDrag(e); }, { passive: false });

    window.addEventListener('mouseup', endDrag);
    window.addEventListener('touchend', endDrag);
  }

  function ensureDefs() {
    if (!svg) return;
    var defs = svg.querySelector('defs');
    if (defs) return;
    defs = createSvgEl('defs', {}, svg);

    var m1 = createSvgEl('marker', { id: 'arrow', markerWidth: 8, markerHeight: 8, refX: 7, refY: 4, orient: 'auto' }, defs);
    createSvgEl('path', { d: 'M0,0 L8,4 L0,8 Z', fill: '#9AAEC0' }, m1);

    var m2 = createSvgEl('marker', { id: 'arrowSig', markerWidth: 8, markerHeight: 8, refX: 7, refY: 4, orient: 'auto' }, defs);
    createSvgEl('path', { d: 'M0,0 L8,4 L0,8 Z', fill: '#4FD18B' }, m2);

    var m3 = createSvgEl('marker', { id: 'arrowSigNeg', markerWidth: 8, markerHeight: 8, refX: 7, refY: 4, orient: 'auto' }, defs);
    createSvgEl('path', { d: 'M0,0 L8,4 L0,8 Z', fill: '#E8626A' }, m3);
  }

  function draw() {
    if (!svg) return;
    svg.innerHTML = '';
    ensureDefs();
    var msgEl = document.getElementById('canvasEmptyMsg');
    if (msgEl) msgEl.style.display = state.nodes.length ? 'none' : 'flex';

    // Draw Edges
    state.edges.forEach(function (edge) {
      var a = state.nodes.find(function (n) { return n.id === edge.from; });
      var b = state.nodes.find(function (n) { return n.id === edge.to; });
      if (!a || !b) return;

      var res = state.results ? state.results.paramLookup[edge.id] : null;
      var cls = edge.type === 'path' ? 'edge-path' : 'edge-cov';
      var markerEnd = 'url(#arrow)';

      if (res && res.p !== undefined && res.p < 0.05) {
        cls += ' sig animated';
        if (res.est < 0) { cls += ' neg'; markerEnd = 'url(#arrowSigNeg)'; }
        else { markerEnd = 'url(#arrowSig)'; }
      }

      if (edge.type === 'path') {
        createSvgEl('path', { d: 'M' + a.x + ',' + a.y + ' L' + b.x + ',' + b.y, class: cls, 'marker-end': markerEnd }, svg);
        var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        var label = '';
        if (res) {
          var star = res.p < 0.001 ? '***' : res.p < 0.01 ? '**' : res.p < 0.05 ? '*' : '';
          label = (edge.fixed ? edge.fixedValue.toFixed(2) : res.est.toFixed(2)) + star;
        } else {
          label = edge.fixed ? String(edge.fixedValue) : '?';
        }
        createSvgEl('rect', { x: mx - 18, y: my - 10, width: 36, height: 16, rx: 4, fill: '#0F1418' }, svg);
        createSvgEl('text', { x: mx, y: my + 3, class: 'edge-label' }, svg).textContent = label;
      } else {
        var mx2 = (a.x + b.x) / 2, my2 = (a.y + b.y) / 2 - 32;
        createSvgEl('path', {
          d: 'M' + a.x + ',' + a.y + ' Q' + mx2 + ',' + my2 + ' ' + b.x + ',' + b.y,
          class: cls,
          'marker-end': 'url(#arrow)',
          'marker-start': 'url(#arrow)'
        }, svg);

        if (res) {
          createSvgEl('rect', { x: mx2 - 18, y: my2 - 10, width: 36, height: 16, rx: 4, fill: '#0F1418' }, svg);
          createSvgEl('text', { x: mx2, y: my2 + 3, class: 'edge-label' }, svg).textContent = res.est.toFixed(2);
        }
      }
    });

    // Pending preview
    if (state.pendingFrom) {
      var a = state.nodes.find(function (n) { return n.id === state.pendingFrom; });
      if (a) createSvgEl('circle', { cx: a.x, cy: a.y, r: 32, fill: 'none', stroke: 'var(--amos)', 'stroke-dasharray': '4 3' }, svg);
    }

    // Draw Nodes
    state.nodes.forEach(function (n) {
      var g = createSvgEl('g', {}, svg);
      if (n.type === 'observed') {
        createSvgEl('rect', { x: n.x - 46, y: n.y - 24, width: 92, height: 48, rx: 8, class: 'node-rect' }, g);
      } else {
        createSvgEl('ellipse', { cx: n.x, cy: n.y, rx: 50, ry: 28, class: 'node-ellipse' }, g);
      }

      createSvgEl('text', { x: n.x, y: n.y + 4, class: 'node-label' }, g).textContent =
        n.name.length > 12 ? n.name.slice(0, 11) + '…' : n.name;

      if (state.results && state.results.r2Values[n.id] !== undefined) {
        var r2Val = state.results.r2Values[n.id];
        createSvgEl('text', { x: n.x, y: n.y + 24, class: 'node-sub' }, g).textContent =
          'R²=' + r2Val.toFixed(2);
      }
    });
  }

  draw();

  /* =========================================================================
     SEM RAM MATHEMATICAL ENGINE
     ========================================================================= */

  function zerosMat(n) {
    return Array.from({ length: n }, function () { return Array(n).fill(0); });
  }

  function invAndDet(M) {
    var n = M.length;
    var A = M.map(function (r) { return r.slice(); });
    var I = zerosMat(n);
    for (var i = 0; i < n; i++) I[i][i] = 1;
    var det = 1;

    for (var col = 0; col < n; col++) {
      var piv = col, max = Math.abs(A[col][col]);
      for (var r = col + 1; r < n; r++) {
        if (Math.abs(A[r][col]) > max) { max = Math.abs(A[r][col]); piv = r; }
      }
      if (max < 1e-12) return null;
      if (piv !== col) {
        var tmpA = A[col]; A[col] = A[piv]; A[piv] = tmpA;
        var tmpI = I[col]; I[col] = I[piv]; I[piv] = tmpI;
        det *= -1;
      }
      var pv = A[col][col];
      det *= pv;
      for (var c = 0; c < n; c++) { A[col][c] /= pv; I[col][c] /= pv; }
      for (r = 0; r < n; r++) {
        if (r === col) continue;
        var f = A[r][col];
        if (f === 0) continue;
        for (c = 0; c < n; c++) { A[r][c] -= f * A[col][c]; I[r][c] -= f * I[col][c]; }
      }
    }
    return { inv: I, det: det };
  }

  function matMul(A, B) {
    var n = A.length, m = B[0].length, k = B.length;
    var R = Array.from({ length: n }, function () { return Array(m).fill(0); });
    for (var i = 0; i < n; i++) {
      for (var j = 0; j < m; j++) {
        var s = 0;
        for (var t = 0; t < k; t++) s += A[i][t] * B[t][j];
        R[i][j] = s;
      }
    }
    return R;
  }

  function transpose(A) {
    return A[0].map(function (_, j) { return A.map(function (r) { return r[j]; }); });
  }

  function subMat(A, n) {
    return A.slice(0, n).map(function (r) { return r.slice(0, n); });
  }

  function gammln(xx) {
    var cof = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    var x = xx, y = xx, tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    var ser = 1.000000000190015;
    for (var j = 0; j < 6; j++) { y += 1; ser += cof[j] / y; }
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
      return 1 - (sum * Math.exp(-x + a * Math.log(x) - gammln(a)));
    } else {
      var b = x + 1 - a, c = 1e30, d = 1 / b, h = d;
      for (var i = 1; i <= 200; i++) {
        var an = -i * (i - a);
        b += 2; d = an * d + b; if (Math.abs(d) < 1e-30) d = 1e-30;
        c = b + an / c; if (Math.abs(c) < 1e-30) c = 1e-30;
        d = 1 / d; var delC = d * c; h *= delC;
        if (Math.abs(delC - 1) < 3e-9) break;
      }
      return Math.exp(-x + a * Math.log(x) - gammln(a)) * h;
    }
  }

  function normalCDF(z) {
    var sign = z < 0 ? -1 : 1; var x = Math.abs(z);
    var a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741, a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
    var t = 1 / (1 + p * x);
    var y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
    return 0.5 * (1 + sign * y);
  }

  // Nelder-Mead Optimization for ML estimation
  function nelderMead(f, x0, opts) {
    opts = opts || {};
    var n = x0.length;
    var maxIter = opts.maxIter || 3500;
    var tol = opts.tol || 1e-9;
    var simplex = [x0.slice()];

    for (var i = 0; i < n; i++) {
      var p = x0.slice();
      p[i] += (Math.abs(p[i]) > 1e-6 ? 0.1 * Math.abs(p[i]) : 0.1);
      simplex.push(p);
    }
    var fvals = simplex.map(f);
    var alpha = 1, gamma = 2, rho = 0.5, sigma = 0.5;

    for (var iter = 0; iter < maxIter; iter++) {
      var idx = fvals.map(function (v, idx2) { return idx2; }).sort(function (a, b) { return fvals[a] - fvals[b]; });
      simplex = idx.map(function (idx2) { return simplex[idx2]; });
      fvals = idx.map(function (idx2) { return fvals[idx2]; });

      if (Math.abs(fvals[n] - fvals[0]) < tol) break;

      var centroid = Array(n).fill(0);
      for (i = 0; i < n; i++) for (var d = 0; d < n; d++) centroid[d] += simplex[i][d] / n;

      var worst = simplex[n];
      var xr = centroid.map(function (c, d) { return c + alpha * (c - worst[d]); });
      var fr = f(xr);

      if (fr < fvals[0]) {
        var xe = centroid.map(function (c, d) { return c + gamma * (xr[d] - c); });
        var fe = f(xe);
        if (fe < fr) { simplex[n] = xe; fvals[n] = fe; }
        else { simplex[n] = xr; fvals[n] = fr; }
      } else if (fr < fvals[n - 1]) {
        simplex[n] = xr; fvals[n] = fr;
      } else {
        var xc = centroid.map(function (c, d) { return c + rho * (worst[d] - c); });
        var fc = f(xc);
        if (fc < fvals[n]) { simplex[n] = xc; fvals[n] = fc; }
        else {
          for (i = 1; i <= n; i++) {
            simplex[i] = simplex[i].map(function (v, d) { return simplex[0][d] + sigma * (v - simplex[0][d]); });
            fvals[i] = f(simplex[i]);
          }
        }
      }
    }
    var sortedIdx = fvals.map(function (v, idx2) { return idx2; }).sort(function (a, b) { return fvals[a] - fvals[b]; });
    return { x: simplex[sortedIdx[0]], f: fvals[sortedIdx[0]] };
  }

  function computeCovariance(observedNodes) {
    var cols = observedNodes.map(function (n) { return n.column; });
    var rows = state.data.rows.filter(function (r) {
      return cols.every(function (c) { return r[c] !== null && r[c] !== undefined; });
    });
    var N = rows.length;
    var p = cols.length;
    var means = cols.map(function (c) {
      return rows.reduce(function (s, r) { return s + r[c]; }, 0) / N;
    });
    var S = zerosMat(p);
    for (var i = 0; i < p; i++) {
      for (var j = 0; j < p; j++) {
        var s = 0;
        for (var k = 0; k < N; k++) s += (rows[k][cols[i]] - means[i]) * (rows[k][cols[j]] - means[j]);
        S[i][j] = s / (N - 1);
      }
    }
    return { S: S, N: N, means: means };
  }

  function runAnalysis() {
    var observedNodes = state.nodes.filter(function (n) { return n.type === 'observed'; });
    var latentNodes = state.nodes.filter(function (n) { return n.type === 'latent'; });

    if (!state.data) { alert('يرجى تحميل أو استيراد ملف بيانات أولاً.'); return; }
    if (observedNodes.length < 2) { alert('يرجى إضافة متغيرين ظاهرين على الأقل للنموذج.'); return; }

    var missingCol = observedNodes.find(function (n) { return !state.data.columns.includes(n.column); });
    if (missingCol) { alert('المتغير "' + missingCol.column + '" غير موجود في البيانات المحمّلة.'); return; }

    var allNodes = observedNodes.concat(latentNodes);
    var idx = {}; allNodes.forEach(function (n, i) { idx[n.id] = i; });
    var k = allNodes.length, p = observedNodes.length;

    var covRes = computeCovariance(observedNodes);
    var S = covRes.S, N = covRes.N;

    var params = [];
    var varStartVar = {};
    for (var i = 0; i < p; i++) varStartVar[i] = S[i][i];

    state.edges.forEach(function (e) {
      if (e.type === 'path' && !e.fixed) {
        params.push({ kind: 'path', edgeId: e.id, i: idx[e.to], j: idx[e.from], start: 0.5 });
      }
      if (e.type === 'cov') {
        params.push({ kind: 'cov', edgeId: e.id, i: idx[e.from], j: idx[e.to], start: 0 });
      }
    });

    allNodes.forEach(function (n) {
      var startVal = n.type === 'observed' ? Math.max(varStartVar[idx[n.id]] * 0.5, 0.05) : 1;
      params.push({ kind: 'var', nodeId: n.id, i: idx[n.id], j: idx[n.id], start: startVal });
    });

    var q = params.length;
    var df = (p * (p + 1) / 2) - q;

    function buildMatrices(theta) {
      var A = zerosMat(k), Sy = zerosMat(k);
      state.edges.forEach(function (e) {
        if (e.type !== 'path') return;
        if (e.fixed) A[idx[e.to]][idx[e.from]] = e.fixedValue;
      });
      params.forEach(function (pr, pi) {
        var v = theta[pi];
        if (pr.kind === 'path') A[pr.i][pr.j] = v;
        else if (pr.kind === 'var') { Sy[pr.i][pr.i] = v; }
        else if (pr.kind === 'cov') { Sy[pr.i][pr.j] = v; Sy[pr.j][pr.i] = v; }
      });
      return { A: A, Sy: Sy };
    }

    function modelSigma(theta) {
      var mRes = buildMatrices(theta);
      var A = mRes.A, Sy = mRes.Sy;
      var I = zerosMat(k); for (var i = 0; i < k; i++) I[i][i] = 1;
      var ImA = I.map(function (row, i) {
        return row.map(function (v, j) { return (i === j ? 1 : 0) - A[i][j]; });
      });
      var invRes = invAndDet(ImA);
      if (!invRes) return null;
      var invIA = invRes.inv;
      var covFull = matMul(matMul(invIA, Sy), transpose(invIA));
      var Sigma = subMat(covFull, p);
      return { Sigma: Sigma, covFull: covFull };
    }

    function fitFn(theta) {
      var penalty = 0;
      params.forEach(function (pr, pi) {
        if (pr.kind === 'var' && theta[pi] <= 1e-4) {
          var diff = 1e-4 - theta[pi];
          penalty += 1000 * diff * diff + 500;
        }
      });
      var m = modelSigma(theta);
      if (!m) return 1e8 + penalty;
      var Sigma = m.Sigma;
      var sInv = invAndDet(Sigma);
      if (!sInv || sInv.det <= 0) return 1e8 + penalty;

      var logDetSigma = Math.log(sInv.det);
      var SxInvSigma = matMul(S, sInv.inv);
      var trace = 0; for (var i = 0; i < p; i++) trace += SxInvSigma[i][i];

      var sDet = invAndDet(S);
      var logDetS = sDet ? Math.log(sDet.det) : 0;
      return logDetSigma + trace - logDetS - p + penalty;
    }

    var x0 = params.map(function (pr) { return pr.start; });
    var optRes = nelderMead(fitFn, x0, { maxIter: 3500 });
    optRes = nelderMead(fitFn, optRes.x, { maxIter: 3500 });

    var thetaHat = optRes.x;
    var FMLmin = Math.max(optRes.f, 0);

    // Independence Model
    var logDetS0 = 0, logDetS = 0;
    for (var i = 0; i < p; i++) logDetS0 += Math.log(Math.max(S[i][i], 1e-9));
    var sDetFull = invAndDet(S);
    logDetS = sDetFull ? Math.log(sDetFull.det) : 0;

    var FML0 = logDetS0 - logDetS;
    var df0 = p * (p - 1) / 2;
    var chisq0 = Math.max((N - 1) * FML0, 0);

    var chisq = (N - 1) * FMLmin;
    var pvalue = df > 0 ? gammq(df / 2, chisq / 2) : NaN;
    var cminDf = df > 0 ? chisq / df : NaN;

    var num = Math.max(chisq - df, 0);
    var den = Math.max(chisq0 - df0, chisq - df, 1e-9);
    var CFI = Math.max(0, Math.min(1, 1 - num / den));
    var TLI = (df > 0 && df0 > 0) ? ((chisq0 / df0) - (chisq / df)) / ((chisq0 / df0) - 1) : NaN;
    var NFI = chisq0 > 0 ? Math.max(0, Math.min(1, (chisq0 - chisq) / chisq0)) : NaN;
    var IFI = (chisq0 - df > 0) ? Math.max(0, Math.min(1, (chisq0 - chisq) / (chisq0 - df))) : NaN;
    var RMSEA = df > 0 ? Math.sqrt(Math.max((chisq - df) / (df * (N - 1)), 0)) : NaN;

    var GFI = Math.max(0, Math.min(1, 1 - (chisq / Math.max(1, (N - 1) * p))));
    var AGFI = (df > 0 && p > 0) ? Math.max(0, Math.min(1, 1 - ((p * (p + 1)) / (2 * df)) * (1 - GFI))) : NaN;

    var sigmaRes = modelSigma(thetaHat);
    var Sigma = sigmaRes.Sigma;
    var srmrSum = 0, srmrCount = 0;
    for (i = 0; i < p; i++) {
      for (var j = i; j < p; j++) {
        var resid = (S[i][j] - Sigma[i][j]) / Math.sqrt(S[i][i] * S[j][j]);
        srmrSum += resid * resid; srmrCount++;
      }
    }
    var SRMR = Math.sqrt(srmrSum / srmrCount);

    // Standard Errors via Numerical Hessian
    var hEps = 1e-4;
    var Hess = zerosMat(q);
    for (i = 0; i < q; i++) {
      for (j = i; j < q; j++) {
        var tpp = thetaHat.slice(), tpm = thetaHat.slice(), tmp = thetaHat.slice(), tmm = thetaHat.slice();
        var hi = hEps * (Math.abs(thetaHat[i]) + 1), hj = hEps * (Math.abs(thetaHat[j]) + 1);
        tpp[i] += hi; tpp[j] += hj;
        tpm[i] += hi; tpm[j] -= hj;
        tmp[i] -= hi; tmp[j] += hj;
        tmm[i] -= hi; tmm[j] -= hj;
        var val = (fitFn(tpp) - fitFn(tpm) - fitFn(tmp) + fitFn(tmm)) / (4 * hi * hj);
        Hess[i][j] = val; Hess[j][i] = val;
      }
    }
    var hInv = invAndDet(Hess);
    var SEs = Array(q).fill(NaN);
    if (hInv) {
      for (i = 0; i < q; i++) {
        var vSE = (2 / N) * hInv.inv[i][i];
        SEs[i] = vSE > 0 ? Math.sqrt(vSE) : NaN;
      }
    }

    // Parameter Estimates Output
    var varParams = {};
    var paramLookup = {};
    var r2Values = {};

    allNodes.forEach(function (n, nIdx) {
      var totalVar = sigmaRes.covFull[nIdx][nIdx];
      var errVar = 0;
      params.forEach(function (pr, pi) {
        if (pr.kind === 'var' && pr.i === nIdx) errVar = thetaHat[pi];
      });
      if (totalVar > 0 && errVar >= 0) {
        var r2Calc = 1 - (errVar / totalVar);
        r2Values[n.id] = Math.max(0, Math.min(1, r2Calc));
      }
    });

    var paramRows = params.map(function (pr, pi) {
      var est = thetaHat[pi];
      var se = SEs[pi];
      var z = se > 0 ? est / se : NaN;
      var pv = isFinite(z) ? 2 * (1 - normalCDF(Math.abs(z))) : NaN;

      var label = '', std = null;
      if (pr.kind === 'path') {
        var fromName = allNodes[pr.j].name;
        var toName = allNodes[pr.i].name;
        label = fromName + ' → ' + toName;

        var sdFrom = Math.sqrt(Math.max(sigmaRes.covFull[pr.j][pr.j], 1e-9));
        var sdTo = Math.sqrt(Math.max(sigmaRes.covFull[pr.i][pr.i], 1e-9));
        std = est * (sdFrom / sdTo);
        paramLookup[pr.edgeId] = { est: est, se: se, z: z, p: pv };
      } else if (pr.kind === 'cov') {
        var nameA = allNodes[pr.i].name;
        var nameB = allNodes[pr.j].name;
        label = nameA + ' ↔ ' + nameB;

        var sdA = Math.sqrt(Math.max(sigmaRes.covFull[pr.i][pr.i], 1e-9));
        var sdB = Math.sqrt(Math.max(sigmaRes.covFull[pr.j][pr.j], 1e-9));
        std = est / (sdA * sdB);
        paramLookup[pr.edgeId] = { est: est, se: se, z: z, p: pv };
      } else {
        label = 'Var(' + allNodes[pr.i].name + ')';
        varParams[pr.nodeId] = est;
      }
      return { label: label, est: est, se: se, z: z, pv: pv, std: std, kind: pr.kind };
    });

    state.results = {
      N: N, p: p, q: q, df: df, chisq: chisq, cminDf: cminDf, pvalue: pvalue,
      CFI: CFI, TLI: TLI, NFI: NFI, IFI: IFI, GFI: GFI, AGFI: AGFI,
      RMSEA: RMSEA, SRMR: SRMR,
      paramRows: paramRows, paramLookup: paramLookup, varParams: varParams, r2Values: r2Values
    };

    renderResults();
    draw();
  }

  function fmt(v, d) {
    if (d === undefined) d = 3;
    return isFinite(v) ? v.toFixed(d) : '—';
  }

  function renderResults() {
    var r = state.results;
    var fitArea = document.getElementById('fitArea');
    if (!fitArea) return;

    if (!r) {
      fitArea.innerHTML = '<p class="empty-note">قم بتشغيل التحليل لاستخراج قيم CMIN/DF, CFI, TLI, NFI, GFI, RMSEA, SRMR.</p>';
      return;
    }

    function cls(metric, val) {
      if (metric === 'cmin') return val <= 3.0 ? 'good' : val <= 5.0 ? 'ok' : 'bad';
      if (metric === 'cfi' || metric === 'gfi') return val >= 0.95 ? 'good' : val >= 0.90 ? 'ok' : 'bad';
      if (metric === 'rmsea') return val <= 0.06 ? 'good' : val <= 0.08 ? 'ok' : 'bad';
      if (metric === 'srmr') return val <= 0.08 ? 'good' : 'bad';
      if (metric === 'p') return val > 0.05 ? 'good' : 'bad';
      return '';
    }

    fitArea.innerHTML =
      '<div class="fit-grid">' +
      '<div class="fit-card ' + cls('cmin', r.cminDf) + '"><div class="lbl">CMIN/DF (χ²/df)</div><div class="val">' + fmt(r.cminDf, 2) + '</div></div>' +
      '<div class="fit-card ' + cls('p', r.pvalue) + '"><div class="lbl">p-value</div><div class="val">' + fmt(r.pvalue, 3) + '</div></div>' +
      '<div class="fit-card ' + cls('cfi', r.CFI) + '"><div class="lbl">CFI</div><div class="val">' + fmt(r.CFI) + '</div></div>' +
      '<div class="fit-card ' + cls('cfi', r.TLI) + '"><div class="lbl">TLI</div><div class="val">' + fmt(r.TLI) + '</div></div>' +
      '<div class="fit-card ' + cls('cfi', r.NFI) + '"><div class="lbl">NFI</div><div class="val">' + fmt(r.NFI) + '</div></div>' +
      '<div class="fit-card ' + cls('cfi', r.IFI) + '"><div class="lbl">IFI</div><div class="val">' + fmt(r.IFI) + '</div></div>' +
      '<div class="fit-card ' + cls('gfi', r.GFI) + '"><div class="lbl">GFI</div><div class="val">' + fmt(r.GFI) + '</div></div>' +
      '<div class="fit-card ' + cls('gfi', r.AGFI) + '"><div class="lbl">AGFI</div><div class="val">' + fmt(r.AGFI) + '</div></div>' +
      '<div class="fit-card ' + cls('rmsea', r.RMSEA) + '"><div class="lbl">RMSEA</div><div class="val">' + fmt(r.RMSEA) + '</div></div>' +
      '<div class="fit-card ' + cls('srmr', r.SRMR) + '"><div class="lbl">SRMR</div><div class="val">' + fmt(r.SRMR) + '</div></div>' +
      '</div>' +
      '<div class="status-line">حجم العينة N=' + r.N + ' · درجات الحرية df=' + r.df +
      (r.df < 0 ? ' ⚠️ (النموذج غير محدد إحصائياً، يرجى زيادة القيود الثابتة)' : ' ✅') + '</div>';

    // Regression Paths Table
    var paramArea = document.getElementById('paramArea');
    var pathRows = r.paramRows.filter(function (p) { return p.kind !== 'var'; });

    var rowsHtml = pathRows.map(function (p) {
      var sig = p.pv < 0.05;
      return '<tr class="' + (sig ? 'sig' : '') + '">' +
        '<td>' + p.label + '</td>' +
        '<td class="est">' + fmt(p.est, 3) + '</td>' +
        '<td>' + fmt(p.se, 3) + '</td>' +
        '<td>' + fmt(p.z, 2) + '</td>' +
        '<td>' + fmt(p.pv, 3) + '</td>' +
        '<td>' + fmt(p.std, 3) + '</td>' +
        '</tr>';
    }).join('');

    if (paramArea) {
      paramArea.innerHTML =
        '<table class="params">' +
        '<tr><th>المسار</th><th>غير مقنن (β)</th><th>الخطأ المعياري</th><th>z</th><th>p</th><th>مقنن (β*)</th></tr>' +
        (rowsHtml || '<tr><td colspan=6 style="color:var(--text-faint)">لا مسارات معرّفة بعد.</td></tr>') +
        '</table>';
    }

    // R-Squared Table
    var r2Area = document.getElementById('r2Area');
    if (r2Area) {
      var r2Html = '<table class="params"><tr><th>المتغير</th><th>مربع الارتباط (R²)</th><th>النسبة المفسرة</th></tr>';
      state.nodes.forEach(function (n) {
        var val = r.r2Values[n.id];
        if (val !== undefined) {
          r2Html += '<tr><td>' + escapeHtml(n.name) + '</td><td class="est">' + fmt(val, 3) + '</td><td>' + (val * 100).toFixed(1) + '%</td></tr>';
        }
      });
      r2Html += '</table>';
      r2Area.innerHTML = r2Html;
    }
  }

  // Button Listeners
  var btnRun = document.getElementById('btnRun');
  if (btnRun) {
    btnRun.addEventListener('click', function () {
      try {
        runAnalysis();
      } catch (err) {
        console.error(err);
        alert('حدث خطأ أثناء تنفيذ التحليل البنائي: ' + err.message);
      }
    });
  }

  // Example Dataset Load
  var btnExample = document.getElementById('btnExample');
  if (btnExample) {
    btnExample.addEventListener('click', function () {
      var N = 250;
      function randn() {
        var u = 0, v = 0;
        while (u === 0) u = Math.random();
        while (v === 0) v = Math.random();
        return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
      }
      var rows = [];
      for (var i = 0; i < N; i++) {
        var F1 = randn();
        var x1 = 0.8 * F1 + randn() * 0.5;
        var x2 = 0.75 * F1 + randn() * 0.5;
        var x3 = 0.7 * F1 + randn() * 0.5;
        var y = 0.6 * F1 + randn() * 0.6;
        rows.push({ x1: x1, x2: x2, x3: x3, y: y });
      }
      setData({ columns: ['x1', 'x2', 'x3', 'y'], rows: rows });

      state.nodes = [
        { id: 'n1', name: 'x1', type: 'observed', x: 440, y: 120, column: 'x1' },
        { id: 'n2', name: 'x2', type: 'observed', x: 440, y: 220, column: 'x2' },
        { id: 'n3', name: 'x3', type: 'observed', x: 440, y: 320, column: 'x3' },
        { id: 'n4', name: 'y', type: 'observed', x: 660, y: 220, column: 'y' },
        { id: 'n5', name: 'F1', type: 'latent', x: 230, y: 220, column: null }
      ];
      state.nodeSeq = 6;
      state.edges = [
        { id: 'e1', type: 'path', from: 'n5', to: 'n1', fixed: true, fixedValue: 1 },
        { id: 'e2', type: 'path', from: 'n5', to: 'n2', fixed: false, fixedValue: 1 },
        { id: 'e3', type: 'path', from: 'n5', to: 'n3', fixed: false, fixedValue: 1 },
        { id: 'e4', type: 'path', from: 'n5', to: 'n4', fixed: false, fixedValue: 1 }
      ];
      state.edgeSeq = 5;
      state.results = null;

      draw();
      renderResults();
    });
  }

  // Export Results Excel (.xlsx)
  var btnExportExcel = document.getElementById('btnExportExcel');
  if (btnExportExcel) {
    btnExportExcel.addEventListener('click', function () {
      if (!state.results) { alert('يرجى تشغيل التحليل البنائي أولاً للحصول على النتائج.'); return; }
      if (typeof XLSX === 'undefined') { alert('مكتبة XLSX غير محمّلة.'); return; }

      var wb = XLSX.utils.book_new();

      // Fit Indices Sheet
      var r = state.results;
      var fitAoA = [
        ['مؤشر المطابقة', 'القيمة'],
        ['CMIN/DF (χ²/df)', r.cminDf],
        ['p-value', r.pvalue],
        ['CFI (Comparative Fit Index)', r.CFI],
        ['TLI (Tucker-Lewis Index)', r.TLI],
        ['NFI (Normed Fit Index)', r.NFI],
        ['IFI (Incremental Fit Index)', r.IFI],
        ['GFI (Goodness of Fit Index)', r.GFI],
        ['AGFI (Adjusted Goodness of Fit)', r.AGFI],
        ['RMSEA', r.RMSEA],
        ['SRMR', r.SRMR],
        ['حجم العينة N', r.N],
        ['درجات الحرية df', r.df]
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(fitAoA), 'مؤشرات_المطابقة');

      // Parameter Estimates Sheet
      var paramAoA = [['المسار', 'التقدير غير المقنن (β)', 'الخطأ المعياري', 'النسبة الحرجة z', 'الدلالة p', 'التقدير المقنن (β*)']];
      r.paramRows.forEach(function (p) {
        paramAoA.push([p.label, p.est, p.se, p.z, p.pv, p.std]);
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(paramAoA), 'تقديرات_المسارات');

      XLSX.writeFile(wb, 'AMOS_SEM_Fit_and_Estimates.xlsx');
    });
  }

  // Save Canvas Diagram as SVG Image
  var btnSaveSvg = document.getElementById('btnSaveSvg');
  if (btnSaveSvg) {
    btnSaveSvg.addEventListener('click', function () {
      var svgData = new XMLSerializer().serializeToString(svg);
      var blob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'amos-path-diagram.svg';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

})();
