// ============================================================
//  CoevaluApp – Google Apps Script Backend
//  Hoja de cálculo: 1L56ShgtTfMalAxsJPNS5Fg64gZFWSdeYKXlr99wUuOw
// ============================================================

var SPREADSHEET_ID  = '1L56ShgtTfMalAxsJPNS5Fg64gZFWSdeYKXlr99wUuOw';
var CONFIG_SHEET    = '_Config';
var TEACHER_PASS    = '9584';

// ── Helpers ──────────────────────────────────────────────────

function getSS() {
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function configSheet() {
  var ss    = getSS();
  var sheet = ss.getSheetByName(CONFIG_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG_SHEET);
    try { sheet.hideSheet(); } catch (e) {}
  }
  return sheet;
}

function configData() {
  var cfg = configSheet();
  var lr  = cfg.getLastRow();
  return lr > 0 ? cfg.getRange(1, 1, lr, 2).getValues() : [];
}

function configFind(key) {
  var data = configData();
  for (var i = 0; i < data.length; i++) {
    if (data[i][0] === key) return { row: i + 1, value: data[i][1].toString() };
  }
  return null;
}

function configSet(key, value) {
  var cfg    = configSheet();
  var found  = configFind(key);
  if (found) {
    cfg.getRange(found.row, 2).setValue(value);
  } else {
    cfg.appendRow([key, value]);
  }
}

function shuffleArray(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

var SKIP_NAMES = ['estudiante','nombre','student','name',''];

function cleanName(v) {
  return v ? v.toString().trim() : '';
}

// ── Serve HTML ────────────────────────────────────────────────

function doGet(e) {
  if (e && e.parameter && e.parameter.api === '1') {
    return apiHandleRequest_(e.parameter.fn, e.parameter.args, e.parameter.callback);
  }
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('Coevaluation')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  try {
    var body = e && e.postData && e.postData.contents ? JSON.parse(e.postData.contents) : {};
    return apiHandleRequest_(body.fn, body.args, body.callback);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ error: 'Invalid request: ' + err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function apiHandleRequest_(fn, args, callback) {
  var methods = {
    getSheets: getSheets,
    getStudents: getStudents,
    validateCourseKey: validateCourseKey,
    getStudentStatus: getStudentStatus,
    submitEvaluation: submitEvaluation,
    getStudentResults: getStudentResults,
    getTeacherDashboard: getTeacherDashboard,
    regenerateCourseKey: regenerateCourseKey
  };
  if (!methods[fn]) return makeApiResponse_({ error: 'Unknown method: ' + fn }, callback);
  try {
    var parsedArgs = Array.isArray(args) ? args : (args ? JSON.parse(args) : []);
    var result = methods[fn].apply(null, parsedArgs);
    return makeApiResponse_(result, callback);
  } catch (err) {
    return makeApiResponse_({ error: err.message }, callback);
  }
}

function makeApiResponse_(payload, callback) {
  var safeCb = callback && /^[A-Za-z_$][\w$\.]*$/.test(callback) ? callback : '';
  if (safeCb) {
    return ContentService
      .createTextOutput(safeCb + '(' + JSON.stringify(payload) + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

// ── API: Courses ──────────────────────────────────────────────

/**
 * Returns all non-config sheet names (courses).
 * Dynamic: reflects any tab additions/renames automatically.
 */
function getSheets() {
  return getSS().getSheets()
    .map(function(s) { return s.getName(); })
    .filter(function(n) { return n.charAt(0) !== '_'; });
}

// ── API: Course Keys ──────────────────────────────────────────

/**
 * Gets or creates the 4-digit access key for a course.
 */
function getCourseKey(course) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var found = configFind('KEY_' + course);
    if (found) return { key: found.value };
    var key = Math.floor(1000 + Math.random() * 9000).toString();
    configSet('KEY_' + course, key);
    return { key: key };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Regenerates the course key. Teacher only.
 */
function regenerateCourseKey(course, teacherPass) {
  if (teacherPass !== TEACHER_PASS) return { error: 'Incorrect teacher password' };
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var key = Math.floor(1000 + Math.random() * 9000).toString();
    configSet('KEY_' + course, key);
    return { key: key };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Validates the student-entered key against the stored course key.
 */
function validateCourseKey(course, inputKey) {
  var result = getCourseKey(course);
  if (result.error) return { valid: false };
  return { valid: result.key === inputKey.toString().trim() };
}

// ── API: Students ─────────────────────────────────────────────

/**
 * Returns the list of students in a course sheet (column A).
 */
function getStudents(course) {
  var ss    = getSS();
  var sheet = ss.getSheetByName(course);
  if (!sheet) return [];
  var lr = sheet.getLastRow();
  if (lr === 0) return [];
  var data = sheet.getRange(1, 1, lr, 1).getValues();
  var out  = [];
  for (var i = 0; i < data.length; i++) {
    var n = cleanName(data[i][0]);
    if (n && SKIP_NAMES.indexOf(n.toLowerCase()) === -1) out.push(n);
  }
  return out;
}

// ── API: Peer Assignment ──────────────────────────────────────

/**
 * Gets existing peer assignment or creates one (3-4 random peers).
 * Stored in _Config as ASSIGN_{course}_{student} → "peer1,peer2,..."
 */
function getOrAssignPeers(course, studentName) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var cKey  = 'ASSIGN_' + course + '_' + studentName;
    var found = configFind(cKey);
    if (found) {
      var peers = found.value.split(',').filter(function(s) { return s.trim(); });
      return { peers: peers };
    }

    // Build list of classmates
    var ss    = getSS();
    var sheet = ss.getSheetByName(course);
    if (!sheet) return { error: 'Class not found' };
    var lr   = sheet.getLastRow();
    if (lr === 0) return { error: 'No students found' };
    var data = sheet.getRange(1, 1, lr, 1).getValues();
    var all  = [];
    for (var i = 0; i < data.length; i++) {
      var n = cleanName(data[i][0]);
      if (n && SKIP_NAMES.indexOf(n.toLowerCase()) === -1 &&
          n.toLowerCase() !== studentName.toLowerCase()) {
        all.push(n);
      }
    }
    if (all.length === 0) return { error: 'No classmates available' };

    all = shuffleArray(all);
    var count = all.length >= 4 ? 4 : all.length;
    var peers = all.slice(0, count);

    configSet(cKey, peers.join(','));
    return { peers: peers };
  } finally {
    lock.releaseLock();
  }
}

// ── API: Evaluation Status ────────────────────────────────────

/**
 * Returns { peers, evaluated } for a student.
 * peers    = assigned peers (from config)
 * evaluated = peers this student has already evaluated (name appears in G/I/K/M of peer's row)
 */
function getStudentStatus(course, studentName) {
  var pr = getOrAssignPeers(course, studentName);
  if (pr.error) return pr;

  var peers = pr.peers;
  var ss    = getSS();
  var sheet = ss.getSheetByName(course);
  if (!sheet) return { error: 'Class not found' };

  var lr   = sheet.getLastRow();
  var data = lr > 0 ? sheet.getRange(1, 1, lr, 13).getValues() : [];

  // Columns G, I, K, M → 0-indexed: 6, 8, 10, 12
  var evalCols = [6, 8, 10, 12];
  var evaluated = [];

  for (var i = 0; i < data.length; i++) {
    var peerName = cleanName(data[i][0]);
    if (!peerName || peers.indexOf(peerName) === -1) continue;
    for (var j = 0; j < evalCols.length; j++) {
      if (cleanName(data[i][evalCols[j]]).toLowerCase() === studentName.toLowerCase()) {
        evaluated.push(peerName);
        break;
      }
    }
  }

  return { peers: peers, evaluated: evaluated };
}

// ── API: Submit Evaluation ────────────────────────────────────

/**
 * Writes one peer evaluation to the spreadsheet.
 * Uses a script-level lock to handle concurrent submissions safely.
 *
 * params = {
 *   course, evaluatorName, evaluatedName,
 *   attitudinal, positives, improvements,
 *   rating (1-5), justification
 * }
 *
 * Column layout (1-indexed):
 *   A=1  Student evaluated
 *   B=2  Attitudinal (appended with ' - ')
 *   C=3  Positive comments (appended)
 *   D=4  Improvements (appended)
 *   E=5  Grade average (recalculated)
 *   F=6  Justification (appended)
 *   G=7  Evaluator 1 name   H=8  Evaluator 1 grade
 *   I=9  Evaluator 2 name   J=10 Evaluator 2 grade
 *   K=11 Evaluator 3 name   L=12 Evaluator 3 grade
 *   M=13 Evaluator 4 name   N=14 Evaluator 4 grade
 */
function submitEvaluation(params) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var ss    = getSS();
    var sheet = ss.getSheetByName(params.course);
    if (!sheet) return { error: 'Class not found' };

    var lr   = sheet.getLastRow();
    if (lr === 0) return { error: 'Empty sheet' };
    var data = sheet.getRange(1, 1, lr, 14).getValues();

    // Find the evaluated student's row
    var rowIdx = -1;
    for (var i = 0; i < data.length; i++) {
      if (cleanName(data[i][0]).toLowerCase() === params.evaluatedName.toLowerCase()) {
        rowIdx = i + 1; // 1-indexed
        break;
      }
    }
    if (rowIdx === -1) return { error: 'Evaluated student not found' };

    var row = data[rowIdx - 1];

    // 0-indexed evaluator name columns: G=6, I=8, K=10, M=12
    var nCols0 = [6, 8, 10, 12];
    // 0-indexed grade columns:         H=7, J=9, L=11, N=13
    var gCols0 = [7, 9, 11, 13];
    // 1-indexed (for sheet.getRange):
    var nCols1 = [7, 9, 11, 13];
    var gCols1 = [8, 10, 12, 14];

    // Prevent duplicate evaluation
    for (var j = 0; j < nCols0.length; j++) {
      if (cleanName(row[nCols0[j]]).toLowerCase() === params.evaluatorName.toLowerCase()) {
        return { error: 'You already evaluated this classmate' };
      }
    }

    // Find empty slot
    var slot = -1;
    for (var j = 0; j < nCols0.length; j++) {
      if (!cleanName(row[nCols0[j]])) { slot = j; break; }
    }
    if (slot === -1) return { error: 'This student already has 4 evaluators' };

    // Write name + grade
    sheet.getRange(rowIdx, nCols1[slot]).setValue(params.evaluatorName);
    sheet.getRange(rowIdx, gCols1[slot]).setValue(parseFloat(params.rating));

    // Append to B, C, D, F
    function appendCell(colIdx1, newVal) {
      var cur = row[colIdx1 - 1] ? row[colIdx1 - 1].toString().trim() : '';
      sheet.getRange(rowIdx, colIdx1).setValue(cur ? cur + ' - ' + newVal : newVal);
    }
    appendCell(2, params.attitudinal);
    appendCell(3, params.positives);
    appendCell(4, params.improvements);
    appendCell(6, params.justification);

    // Recalculate average (column E = 5)
    var fresh  = sheet.getRange(rowIdx, 1, 1, 14).getValues()[0];
    var grades = [];
    for (var k = 0; k < gCols0.length; k++) {
      var g = fresh[gCols0[k]];
      if (g !== '' && g !== null && !isNaN(parseFloat(g))) grades.push(parseFloat(g));
    }
    if (grades.length > 0) {
      var avg = grades.reduce(function(a, b) { return a + b; }, 0) / grades.length;
      sheet.getRange(rowIdx, 5).setValue(Math.round(avg * 10) / 10);
    }

    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

// ── API: Student Results ──────────────────────────────────────

/**
 * Returns a student's own evaluation feedback (columns B-F).
 * Only call after verifying the student has completed all evaluations.
 */
function getStudentResults(course, studentName) {
  var ss    = getSS();
  var sheet = ss.getSheetByName(course);
  if (!sheet) return { error: 'Class not found' };

  var lr   = sheet.getLastRow();
  if (lr === 0) return { error: 'No data' };
  var data = sheet.getRange(1, 1, lr, 6).getValues();

  for (var i = 0; i < data.length; i++) {
    if (cleanName(data[i][0]).toLowerCase() === studentName.toLowerCase()) {
      var grade = data[i][4];
      return {
        attitudinal  : data[i][1] ? data[i][1].toString() : '',
        positives    : data[i][2] ? data[i][2].toString() : '',
        improvements : data[i][3] ? data[i][3].toString() : '',
        grade        : (grade !== '' && grade !== null && !isNaN(parseFloat(grade)))
                         ? parseFloat(grade).toFixed(1) : null,
        justification: data[i][5] ? data[i][5].toString() : ''
      };
    }
  }
  return { error: 'Student not found' };
}

// ── API: Teacher Dashboard ────────────────────────────────────

/**
 * Full dashboard data for the teacher.
 * Returns per-student: assignments, who they've evaluated, evaluators received, grade.
 */
function getTeacherDashboard(course, teacherPass) {
  if (teacherPass !== TEACHER_PASS) return { error: 'Incorrect teacher password' };

  var ss    = getSS();
  var sheet = ss.getSheetByName(course);
  if (!sheet) return { error: 'Class not found' };

  var lr   = sheet.getLastRow();
  var data = lr > 0 ? sheet.getRange(1, 1, lr, 14).getValues() : [];
  var cfgD = configData();

  var nCols0  = [6, 8, 10, 12]; // evaluator name cols (0-indexed)
  var students = [];

  for (var i = 0; i < data.length; i++) {
    var sName = cleanName(data[i][0]);
    if (!sName || SKIP_NAMES.indexOf(sName.toLowerCase()) !== -1) continue;

    // Retrieve assignment from config
    var assignKey = 'ASSIGN_' + course + '_' + sName;
    var assigned  = [];
    for (var j = 0; j < cfgD.length; j++) {
      if (cfgD[j][0] === assignKey) {
        assigned = cfgD[j][1].toString().split(',').filter(function(s) { return s.trim(); });
        break;
      }
    }

    // Find who this student has evaluated
    var evaluated = [];
    for (var k = 0; k < data.length; k++) {
      var peer = cleanName(data[k][0]);
      if (!peer || peer.toLowerCase() === sName.toLowerCase()) continue;
      for (var m = 0; m < nCols0.length; m++) {
        if (cleanName(data[k][nCols0[m]]).toLowerCase() === sName.toLowerCase()) {
          evaluated.push(peer);
          break;
        }
      }
    }

    // Count evaluators received
    var received = 0;
    for (var n = 0; n < nCols0.length; n++) {
      if (cleanName(data[i][nCols0[n]])) received++;
    }

    var g = data[i][4];
    students.push({
      name              : sName,
      assigned          : assigned,
      evaluated         : evaluated,
      completed         : assigned.length > 0 && evaluated.length >= assigned.length,
      evaluatorsReceived: received,
      grade             : (g !== '' && g !== null && !isNaN(parseFloat(g)))
                            ? parseFloat(g).toFixed(1) : '-'
    });
  }

  return {
    students : students,
    courseKey: getCourseKey(course).key
  };
}
