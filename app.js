(function () {
  "use strict";

  var DAY_ORDER = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

  var state = {
    mode: "kelas",       // 'kelas' | 'guru' | 'kosong'
    data: null,          // loaded schedule.json
    classItems: [],      // sorted class names
    teacherItems: [],    // sorted teacher names
    selected: null,       // currently selected class or teacher name
    dayJamIndex: {},     // { hari: [ {jam, waktu, busy:Set<string>} ] } sorted by jam
    kosongDay: null,      // currently chosen hari in "Cari Guru Kosong"
    kosongJam: []          // array of selected jam numbers (as numbers)
  };

  var els = {};

  document.addEventListener("DOMContentLoaded", init);

  function init() {
    els.metaLine = document.getElementById("metaLine");
    els.printBtn = document.getElementById("printBtn");
    els.modeBtns = document.querySelectorAll(".modeSwitch__btn");
    els.pickerSection = document.getElementById("pickerSection");
    els.pickerLabel = document.getElementById("pickerLabel");
    els.pickerSelect = document.getElementById("pickerSelect");
    els.pickerSearch = document.getElementById("pickerSearch");
    els.pickerList = document.getElementById("pickerList");
    els.emptyState = document.getElementById("emptyState");
    els.scheduleArea = document.getElementById("scheduleArea");
    els.scheduleTitle = document.getElementById("scheduleTitle");
    els.scheduleSub = document.getElementById("scheduleSub");
    els.dayGroups = document.getElementById("dayGroups");
    els.kosongSection = document.getElementById("kosongSection");
    els.dayChips = document.getElementById("dayChips");
    els.jamChecks = document.getElementById("jamChecks");
    els.findBtn = document.getElementById("findBtn");
    els.clearKosongBtn = document.getElementById("clearKosongBtn");
    els.kosongResult = document.getElementById("kosongResult");
    els.kosongTitle = document.getElementById("kosongTitle");
    els.kosongSub = document.getElementById("kosongSub");
    els.kosongList = document.getElementById("kosongList");
    els.dashboardArea = document.getElementById("dashboardArea");
    els.statGrid = document.getElementById("statGrid");
    els.loadTopList = document.getElementById("loadTopList");
    els.loadBottomList = document.getElementById("loadBottomList");
    els.busiestList = document.getElementById("busiestList");
    els.conflictList = document.getElementById("conflictList");
    els.emptyClassList = document.getElementById("emptyClassList");

    els.printBtn.addEventListener("click", function () { window.print(); });

    els.modeBtns.forEach(function (btn) {
      btn.addEventListener("click", function () { setMode(btn.getAttribute("data-mode")); });
    });

    els.pickerSelect.addEventListener("change", function () {
      selectItem(els.pickerSelect.value);
    });

    els.pickerSearch.addEventListener("input", function () {
      renderSearchList(els.pickerSearch.value.trim().toLowerCase());
    });

    els.pickerSearch.addEventListener("focus", function () {
      renderSearchList(els.pickerSearch.value.trim().toLowerCase());
    });

    document.addEventListener("click", function (e) {
      if (!els.pickerList.contains(e.target) && e.target !== els.pickerSearch) {
        els.pickerList.hidden = true;
      }
    });

    els.findBtn.addEventListener("click", runKosongSearch);
    els.clearKosongBtn.addEventListener("click", resetKosongPicker);

    fetch("schedule.json")
      .then(function (r) { return r.json(); })
      .then(function (json) {
        state.data = json;
        var meta = json.meta || {};
        els.metaLine.textContent =
          (meta.sekolah || "") + " · Jadwal Pelajaran · Semester " +
          (meta.semester || "") + " · TA " + (meta.tahun_ajaran || "");

        state.classItems = (json.classes || []).slice().sort(sortClassNames);
        state.teacherItems = (json.teachers || []).slice().sort(function (a, b) {
          return a.localeCompare(b, "id");
        });

        state.dayJamIndex = buildDayJamIndex(json.records || []);

        setMode("kelas");
      })
      .catch(function (err) {
        els.emptyState.innerHTML = "<p>Gagal memuat data jadwal (schedule.json). Pastikan file ini dibuka melalui server web, bukan langsung dari file sistem.</p>";
        console.error(err);
      });
  }

  function buildDayJamIndex(records) {
    var index = {};
    records.forEach(function (rec) {
      if (!index[rec.hari]) index[rec.hari] = [];
      var busy = {};
      Object.keys(rec.kelas).forEach(function (className) {
        var guru = rec.kelas[className].guru;
        if (guru && guru !== "UPACARA") busy[guru] = true;
      });
      index[rec.hari].push({ jam: rec.jam, waktu: rec.waktu, busy: busy });
    });
    Object.keys(index).forEach(function (day) {
      index[day].sort(function (a, b) { return a.jam - b.jam; });
    });
    return index;
  }

  function sortClassNames(a, b) {
    // Order by grade prefix (X, XI, XII) then numeric suffix
    var gradeRank = { "X": 0, "XI": 1, "XII": 2 };
    function parts(s) {
      var m = s.match(/^([A-Za-z]+)[\s-]?[A-Za-z]?(\d+)?$/);
      var grade = s.split(/[- ]/)[0];
      var num = parseInt((s.match(/(\d+)$/) || [0, 0])[1], 10) || 0;
      return { grade: grade, num: num };
    }
    var pa = parts(a), pb = parts(b);
    var ra = gradeRank[pa.grade] !== undefined ? gradeRank[pa.grade] : 9;
    var rb = gradeRank[pb.grade] !== undefined ? gradeRank[pb.grade] : 9;
    if (ra !== rb) return ra - rb;
    if (pa.num !== pb.num) return pa.num - pb.num;
    return a.localeCompare(b, "id");
  }

  function setMode(mode) {
    state.mode = mode;
    state.selected = null;

    document.body.classList.toggle("mode-guru", mode === "guru");
    document.body.classList.toggle("mode-kelas", mode === "kelas");

    els.modeBtns.forEach(function (btn) {
      var active = btn.getAttribute("data-mode") === mode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    els.scheduleArea.hidden = true;
    els.kosongResult.hidden = true;
    els.dashboardArea.hidden = true;

    if (mode === "kosong") {
      els.pickerSection.hidden = true;
      els.kosongSection.hidden = false;
      els.emptyState.hidden = true;
      initKosongPicker();
      return;
    }

    if (mode === "dashboard") {
      els.pickerSection.hidden = true;
      els.kosongSection.hidden = true;
      els.emptyState.hidden = true;
      els.dashboardArea.hidden = false;
      renderDashboard();
      return;
    }

    els.pickerSection.hidden = false;
    els.kosongSection.hidden = true;

    els.pickerLabel.textContent = mode === "kelas" ? "Pilih Kelas" : "Pilih Guru";
    els.pickerSearch.placeholder = mode === "kelas" ? "Cari kelas… (mis. XI-F3)" : "Cari nama guru…";
    els.pickerSearch.value = "";
    els.pickerList.hidden = true;

    var items = mode === "kelas" ? state.classItems : state.teacherItems;
    els.pickerSelect.innerHTML = "<option value=''>— pilih —</option>" +
      items.map(function (name) {
        return "<option value=\"" + escapeAttr(name) + "\">" + escapeHtml(name) + "</option>";
      }).join("");

    els.emptyState.hidden = false;
  }

  function initKosongPicker() {
    var days = Object.keys(state.dayJamIndex).sort(function (a, b) {
      var ia = DAY_ORDER.indexOf(a), ib = DAY_ORDER.indexOf(b);
      if (ia === -1) ia = 99;
      if (ib === -1) ib = 99;
      return ia - ib;
    });

    els.dayChips.innerHTML = days.map(function (day) {
      var active = day === state.kosongDay ? " is-active" : "";
      return "<button type='button' class='dayChip" + active + "' data-day=\"" + escapeAttr(day) + "\">" + escapeHtml(day) + "</button>";
    }).join("");

    Array.prototype.forEach.call(els.dayChips.querySelectorAll(".dayChip"), function (btn) {
      btn.addEventListener("click", function () {
        state.kosongDay = btn.getAttribute("data-day");
        state.kosongJam = [];
        els.kosongResult.hidden = true;
        initKosongPicker();
      });
    });

    renderJamChecks();
    updateFindBtnState();
  }

  function renderJamChecks() {
    if (!state.kosongDay) {
      els.jamChecks.innerHTML = "<p class='kosongPicker__hint'>Pilih hari terlebih dahulu.</p>";
      return;
    }
    var slots = state.dayJamIndex[state.kosongDay] || [];
    els.jamChecks.innerHTML = slots.map(function (slot) {
      var checked = state.kosongJam.indexOf(slot.jam) !== -1;
      return "<label class='jamCheck" + (checked ? " is-checked" : "") + "' data-jam='" + slot.jam + "'>" +
        "<input type='checkbox' " + (checked ? "checked" : "") + " data-jam='" + slot.jam + "'>" +
        "<span class='jamCheck__label'><span class='jamCheck__jam'>Jam " + slot.jam + "</span>" +
        "<span class='jamCheck__waktu'>" + escapeHtml(slot.waktu) + "</span></span></label>";
    }).join("");

    Array.prototype.forEach.call(els.jamChecks.querySelectorAll("input[type=checkbox]"), function (input) {
      input.addEventListener("change", function () {
        var jam = parseInt(input.getAttribute("data-jam"), 10);
        var idx = state.kosongJam.indexOf(jam);
        if (input.checked && idx === -1) state.kosongJam.push(jam);
        if (!input.checked && idx !== -1) state.kosongJam.splice(idx, 1);
        input.closest(".jamCheck").classList.toggle("is-checked", input.checked);
        updateFindBtnState();
      });
    });
  }

  function updateFindBtnState() {
    els.findBtn.disabled = !(state.kosongDay && state.kosongJam.length);
  }

  function resetKosongPicker() {
    state.kosongDay = null;
    state.kosongJam = [];
    els.kosongResult.hidden = true;
    initKosongPicker();
  }

  function runKosongSearch() {
    if (!state.kosongDay || !state.kosongJam.length) return;
    var slots = (state.dayJamIndex[state.kosongDay] || []).filter(function (s) {
      return state.kosongJam.indexOf(s.jam) !== -1;
    });
    if (!slots.length) return;

    var free = state.teacherItems.filter(function (teacher) {
      return slots.every(function (slot) { return !slot.busy[teacher]; });
    });

    var jamLabel = state.kosongJam.slice().sort(function (a, b) { return a - b; })
      .map(function (j) { return "Jam " + j; }).join(", ");

    els.kosongTitle.textContent = "Guru Kosong — " + state.kosongDay;
    els.kosongSub.textContent = jamLabel + " · " + free.length + " dari " + state.teacherItems.length + " guru tersedia sepanjang jam yang dipilih";

    els.kosongList.innerHTML = free.length
      ? free.map(function (name) { return "<div class='kosongCard'>" + escapeHtml(name) + "</div>"; }).join("")
      : "<div class='kosongEmpty'>Tidak ada guru yang kosong penuh pada kombinasi jam ini.</div>";

    els.kosongResult.hidden = false;
    els.kosongResult.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function computeDashboardStats() {
    var records = state.data.records;
    var classes = state.classItems;
    var teachers = state.teacherItems;

    var totalTeachingHours = 0;
    var load = {};
    teachers.forEach(function (t) { load[t] = 0; });

    var slotConcurrency = []; // { hari, jam, waktu, count }
    var conflicts = []; // { hari, jam, waktu, guru, kelas: [] }
    var globalSlots = {}; // "hari|jam" -> waktu

    records.forEach(function (rec) {
      var key = rec.hari + "|" + rec.jam;
      globalSlots[key] = { hari: rec.hari, jam: rec.jam, waktu: rec.waktu };

      var seenBy = {}; // guru -> [kelas]
      var count = 0;
      Object.keys(rec.kelas).forEach(function (className) {
        var cell = rec.kelas[className];
        if (cell.guru && cell.guru !== "UPACARA") {
          totalTeachingHours++;
          count++;
          if (load[cell.guru] === undefined) load[cell.guru] = 0;
          load[cell.guru]++;
          if (!seenBy[cell.guru]) seenBy[cell.guru] = [];
          seenBy[cell.guru].push(className);
        }
      });
      slotConcurrency.push({ hari: rec.hari, jam: rec.jam, waktu: rec.waktu, count: count });

      Object.keys(seenBy).forEach(function (guru) {
        if (seenBy[guru].length > 1) {
          conflicts.push({ hari: rec.hari, jam: rec.jam, waktu: rec.waktu, guru: guru, kelas: seenBy[guru] });
        }
      });
    });

    var loadArr = Object.keys(load).map(function (t) { return { name: t, jam: load[t] }; });
    loadArr.sort(function (a, b) { return b.jam - a.jam; });
    var loadTop = loadArr.slice(0, 5);
    var loadBottom = loadArr.slice().sort(function (a, b) { return a.jam - b.jam; }).slice(0, 5);

    var avgLoad = teachers.length ? (totalTeachingHours / teachers.length) : 0;

    slotConcurrency.sort(function (a, b) { return b.count - a.count; });
    var busiest = slotConcurrency.slice(0, 5);

    var globalSlotList = Object.keys(globalSlots).map(function (k) { return globalSlots[k]; });
    var emptyClasses = classes.map(function (className) {
      var filled = {};
      records.forEach(function (rec) {
        if (rec.kelas[className]) filled[rec.hari + "|" + rec.jam] = true;
      });
      var missing = globalSlotList.length - Object.keys(filled).length;
      return { name: className, missing: missing };
    }).filter(function (c) { return c.missing > 0; })
      .sort(function (a, b) { return b.missing - a.missing; });

    return {
      totalClasses: classes.length,
      totalTeachers: teachers.length,
      totalTeachingHours: totalTeachingHours,
      avgLoad: avgLoad,
      loadTop: loadTop,
      loadBottom: loadBottom,
      busiest: busiest,
      conflicts: conflicts,
      emptyClasses: emptyClasses
    };
  }

  function renderDashboard() {
    var stats = computeDashboardStats();

    els.statGrid.innerHTML = [
      { value: stats.totalTeachers, label: "Total Guru" },
      { value: stats.totalClasses, label: "Total Kelas/Rombel" },
      { value: stats.totalTeachingHours, label: "Total Jam Mengajar / Minggu" },
      { value: stats.avgLoad.toFixed(1), label: "Rata-rata Jam / Guru" }
    ].map(function (s) {
      return "<div class='statCard'><div class='statCard__value'>" + s.value +
        "</div><div class='statCard__label'>" + s.label + "</div></div>";
    }).join("");

    els.loadTopList.innerHTML = stats.loadTop.map(function (t) {
      return "<div class='dashRow-item'><span class='dashRow-item__name'>" + escapeHtml(t.name) +
        "</span><span class='dashRow-item__value'>" + t.jam + " jam</span></div>";
    }).join("") || "<p class='dashNote'>Belum ada data.</p>";

    els.loadBottomList.innerHTML = stats.loadBottom.map(function (t) {
      return "<div class='dashRow-item'><span class='dashRow-item__name'>" + escapeHtml(t.name) +
        "</span><span class='dashRow-item__value'>" + t.jam + " jam</span></div>";
    }).join("") || "<p class='dashNote'>Belum ada data.</p>";

    els.busiestList.innerHTML = stats.busiest.map(function (s) {
      return "<div class='dashRow-item'><span class='dashRow-item__name'>" + escapeHtml(s.hari) + " · Jam " + s.jam +
        " (" + escapeHtml(s.waktu) + ")</span><span class='dashRow-item__value'>" + s.count + " guru mengajar</span></div>";
    }).join("") || "<p class='dashNote'>Belum ada data.</p>";

    if (stats.conflicts.length) {
      els.conflictList.innerHTML = "<div class='dashWarn'>Ditemukan " + stats.conflicts.length +
        " potensi bentrok jadwal.</div>" +
        stats.conflicts.map(function (c) {
          return "<div class='dashRow-item'><span class='dashRow-item__name'>" + escapeHtml(c.guru) + " — " +
            escapeHtml(c.hari) + " Jam " + c.jam + "</span><span class='dashRow-item__value'>" +
            escapeHtml(c.kelas.join(", ")) + "</span></div>";
        }).join("");
    } else {
      els.conflictList.innerHTML = "<p class='dashOk'>✓ Tidak ditemukan bentrok jadwal guru.</p>";
    }

    if (stats.emptyClasses.length) {
      els.emptyClassList.innerHTML = stats.emptyClasses.map(function (c) {
        return "<div class='dashRow-item'><span class='dashRow-item__name'>" + escapeHtml(c.name) +
          "</span><span class='dashRow-item__value'>" + c.missing + " jam kosong</span></div>";
      }).join("");
    } else {
      els.emptyClassList.innerHTML = "<p class='dashOk'>✓ Semua kelas terjadwal penuh, tidak ada jam kosong.</p>";
    }
  }

  function renderSearchList(query) {
    var items = state.mode === "kelas" ? state.classItems : state.teacherItems;
    var filtered = query
      ? items.filter(function (n) { return n.toLowerCase().indexOf(query) !== -1; })
      : items;

    if (!filtered.length) {
      els.pickerList.innerHTML = "<div class='picker__list-item'>Tidak ditemukan</div>";
    } else {
      els.pickerList.innerHTML = filtered.map(function (name) {
        var sel = name === state.selected ? " is-selected" : "";
        return "<div class='picker__list-item" + sel + "' data-name=\"" + escapeAttr(name) + "\">" + escapeHtml(name) + "</div>";
      }).join("");
    }
    els.pickerList.hidden = false;

    Array.prototype.forEach.call(els.pickerList.querySelectorAll(".picker__list-item[data-name]"), function (el) {
      el.addEventListener("click", function () {
        var name = el.getAttribute("data-name");
        els.pickerSelect.value = name;
        els.pickerSearch.value = name;
        els.pickerList.hidden = true;
        selectItem(name);
      });
    });
  }

  function selectItem(name) {
    if (!name) {
      state.selected = null;
      els.scheduleArea.hidden = true;
      els.emptyState.hidden = false;
      return;
    }
    state.selected = name;
    els.pickerSelect.value = name;
    els.emptyState.hidden = true;
    els.scheduleArea.hidden = false;

    if (state.mode === "kelas") {
      renderKelasSchedule(name);
    } else {
      renderGuruSchedule(name);
    }
  }

  function renderKelasSchedule(className) {
    els.scheduleTitle.textContent = "Kelas " + className;

    var rows = [];
    state.data.records.forEach(function (rec) {
      var cell = rec.kelas[className];
      if (!cell) return;
      rows.push({
        hari: rec.hari,
        jam: rec.jam,
        waktu: rec.waktu,
        mapel: cell.mapel,
        guru: cell.guru
      });
    });

    els.scheduleSub.textContent = rows.length + " jam pelajaran terjadwal dalam seminggu";

    renderDayGroups(rows, function (row) {
      return [
        { cls: "col-jam", html: "Jam " + row.jam },
        { cls: "col-waktu", html: escapeHtml(row.waktu) },
        { cls: "col-mapel", html: escapeHtml(row.mapel) },
        { cls: "col-extra", html: row.guru && row.guru !== "UPACARA" ? escapeHtml(row.guru) : "" }
      ];
    }, function (row) {
      return row.mapel === "UPACARA" ? "is-upacara" : "";
    });
  }

  function renderGuruSchedule(teacherName) {
    els.scheduleTitle.textContent = teacherName;

    var rows = [];
    state.data.records.forEach(function (rec) {
      Object.keys(rec.kelas).forEach(function (className) {
        var cell = rec.kelas[className];
        if (cell.guru === teacherName) {
          rows.push({
            hari: rec.hari,
            jam: rec.jam,
            waktu: rec.waktu,
            mapel: cell.mapel,
            kelas: className
          });
        }
      });
    });

    els.scheduleSub.textContent = rows.length + " jam mengajar terjadwal dalam seminggu di " +
      uniqueCount(rows, "kelas") + " kelas";

    renderDayGroups(rows, function (row) {
      return [
        { cls: "col-jam", html: "Jam " + row.jam },
        { cls: "col-waktu", html: escapeHtml(row.waktu) },
        { cls: "col-mapel", html: escapeHtml(row.mapel) },
        { cls: "col-extra", html: "<span class='tag'>" + escapeHtml(row.kelas) + "</span>" }
      ];
    }, function () { return ""; });
  }

  function uniqueCount(rows, key) {
    var s = {};
    rows.forEach(function (r) { s[r[key]] = true; });
    return Object.keys(s).length;
  }

  function renderDayGroups(rows, cellsFn, rowClassFn) {
    var byDay = {};
    rows.forEach(function (row) {
      if (!byDay[row.hari]) byDay[row.hari] = [];
      byDay[row.hari].push(row);
    });

    var days = Object.keys(byDay).sort(function (a, b) {
      var ia = DAY_ORDER.indexOf(a), ib = DAY_ORDER.indexOf(b);
      if (ia === -1) ia = 99;
      if (ib === -1) ib = 99;
      return ia - ib;
    });

    if (!days.length) {
      els.dayGroups.innerHTML = "<div class='emptyState'><p>Tidak ada jadwal ditemukan.</p></div>";
      return;
    }

    els.dayGroups.innerHTML = days.map(function (day) {
      var dayRows = byDay[day].slice().sort(function (a, b) { return a.jam - b.jam; });
      var rowsHtml = dayRows.map(function (row) {
        var cells = cellsFn(row);
        var rowClass = rowClassFn(row);
        return "<tr class='" + rowClass + "'>" +
          cells.map(function (c) { return "<td class='" + c.cls + "'>" + c.html + "</td>"; }).join("") +
          "</tr>";
      }).join("");

      return "<div class='dayGroup'>" +
        "<div class='dayGroup__header'><span>" + escapeHtml(day) + "</span>" +
        "<span class='dayGroup__count'>" + dayRows.length + " jam</span></div>" +
        "<table class='dayTable'><thead><tr>" +
        "<th class='col-jam'>Jam</th><th class='col-waktu'>Waktu</th><th class='col-mapel'>Mata Pelajaran</th><th class='col-extra'>" +
        (state.mode === "kelas" ? "Guru" : "Kelas") + "</th>" +
        "</tr></thead><tbody>" + rowsHtml + "</tbody></table></div>";
    }).join("");
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function escapeAttr(str) {
    return escapeHtml(str).replace(/"/g, "&quot;");
  }
})();
