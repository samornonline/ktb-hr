/**
 * KTB Police HR - ระบบบริหารจัดการกำลังพลเจ้าหน้าที่ตำรวจ ประจำสถานี
 * Backend: Google Apps Script
 * Database: Google Sheets
 * Storage: Google Drive
 */

// ==================== 1. CONFIGURATION (แก้ไขเพียง 5 บรรทัดนี้) ====================
const SHEET_ID = "1iWK6QAiREJvuq2uvyghhfVGK3-Bhh7c8HJI6dE71w8s";
const WEB_APP_URL = "https://script.google.com/macros/s/AKfycbw1cksP992Jt-6QocZpysvYg7l8F51bVvzO3LlhO64qLU0hAM2VIfHcSSm_dtpTMMkO/exec";
const FOLDER_ID = "1BtqqqDS3_Vrx6ttrJd0seYmvgm57Vzwc";
// บัญชีผู้ดูแลระบบ (ชื่อผู้ใช้ : รหัสผ่าน 4 ตัว)
const ADMIN_ACCOUNTS_ = {
  admin1: "pol1",
  admin2: "pol2",
  admin3: "pol3",
  admin4: "pol4",
  admin5: "pol5",
  admin6: "pol6"
};
// ==================================================================================

const TIMEZONE = "Asia/Bangkok";
const SESSION_TTL_SECONDS = 21600; // 6 ชั่วโมง (เพดานสูงสุดของ CacheService)
const SESSION_IDLE_SECONDS = 330; // ไม่ได้ใช้งานเกินนี้ถือว่าหมดอายุ (หน้าเว็บออกจากระบบที่ 5 นาที เซิร์ฟเวอร์เผื่อไว้ 30 วินาที)
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 300; // 5 นาที
const AUDIT_MAX_ROWS_ = 2000; // จำนวนบันทึกการใช้งานสูงสุดที่ส่งไปหน้าเว็บ

// ==================== ROLES ====================
const ROLE_ADMIN = "ADMIN";         // แอดมิน: ดำเนินการได้ทั้งหมด
const ROLE_COMMANDER = "COMMANDER"; // อำนวยการ: แก้ไขการลา การอบรม ข้อมูลเจ้าหน้าที่
const ROLE_OFFICER = "OFFICER";     // เจ้าหน้าที่: แก้ไขข้อมูลส่วนตัวของตนเองเท่านั้น
const ROLE_LIST_ = [ROLE_ADMIN, ROLE_COMMANDER, ROLE_OFFICER];
const ROLE_GUEST = "GUEST";            // บุคคลทั่วไป: ดูข้อมูลได้อย่างเดียว ไม่มีรหัสผ่าน ไม่เห็นเลขบัตรประชาชนและเหตุผลการลา
const GUEST_USERNAME_ = "guest";
// สิทธิ์ที่เรียกฟังก์ชันอ่านข้อมูลได้ (บุคคลทั่วไปอ่านได้เฉพาะฟังก์ชันที่ระบุไว้ที่นี่)
const READ_ROLES_ = [ROLE_ADMIN, ROLE_COMMANDER, ROLE_OFFICER, ROLE_GUEST];
const STATUS_WORM_FILE_ID_ = "1yFBLtgLvXF-1v6nvExruRuj7RenlzI2G"; // รูปหนอนบนแถบสถานะ (ไม่ใช่ข้อมูลส่วนตัว)
const MANAGER_ROLES_ = [ROLE_ADMIN, ROLE_COMMANDER];
const ADMIN_ROLES_ = [ROLE_ADMIN];
// สถานะปฏิบัติหน้าที่ (รหัสที่เก็บในชีต): ปฏิบัติหน้าที่ / ไปช่วยราชการ / มาช่วยราชการ
const SERVICE_STATUS_LIST_ = ["ON_DUTY", "SECONDED_OUT", "SECONDED_IN"];
// หน้าที่พิเศษที่เลือกได้หลายอย่าง: Local CAT, ครูตำรวจ D.A.R.E., จิตอาสา, วิทยากร, ครูฝึก
const SPECIAL_ROLE_TYPES_ = ["LOCAL_CAT", "DARE", "VOLUNTEER", "LECTURER", "TRAINER"];
const SALARY_AMOUNT_PATTERN_ = /^\d{1,5}$/;
// อัตราเงินเดือนตามตารางมาตรฐาน ป.1–ส.4
const SALARY_LEVELS_ = ["ป.1", "ป.2", "ป.3", "ส.1", "ส.2", "ส.3", "ส.4"];
// ฟิลด์ที่เจ้าหน้าที่แก้ไขข้อมูลของตนเองได้ (ไม่รวมยศ ตำแหน่ง สายงาน สถานะ เลขบัตร)
const OFFICER_EDITABLE_FIELDS_ = [
  "BirthDate", "Phone", "Address", "EmergencyContact", "EmergencyPhone",
  "Education", "BloodType", "PhotoFileID", "SportsColor", "ShirtT", "ShirtJacket", "ShirtPolo",
  "ShirtNumber", "ShirtBackText", "ProfileTrainings"
];

const SHEET_SCHEMAS = {
  Settings: ["Key", "Value", "Description", "UpdatedAt", "UpdatedBy"],
  Users: ["UserID", "Username", "PasswordHash", "FullName", "Role", "PersonnelID", "Status", "CreatedAt", "UpdatedAt"],
  Personnel: [
    "PersonnelID", "BadgeNumber", "Rank", "FirstName", "LastName", "Gender", "BirthDate",
    "CitizenID", "Position", "PositionNo", "Department", "Phone", "Email", "Address", "StartDate",
    "Education", "BloodType", "EmergencyContact", "EmergencyPhone", "PhotoFileID",
    "SportsColor", "ShirtT", "ShirtJacket", "ShirtPolo", "ProfileTrainingsJSON",
    "ServiceStatus", "SecondFromUnit", "SecondToUnit", "SecondStartDate", "SecondEndDate", "SalaryRate", "SalaryStep", "SalaryAmount", "RiotCompany", "RiotPositionNo", "SpecialRolesJSON", "CallSignID", "DutyNote",
    "LeaveQuotaSick", "LeaveQuotaVacation", "LeaveQuotaPersonal", "Status", "Notes", "CreatedAt", "UpdatedAt"
  ],
  Leaves: [
    "LeaveID", "PersonnelID", "FullName", "Rank", "Department", "LeaveType",
    "StartDate", "EndDate", "TotalDays", "Reason", "ContactDuringLeave", "AttachmentFileID",
    "ApprovalStatus", "ApproverName", "ApprovalDate", "ApprovalNotes", "CreatedBy", "CreatedAt", "UpdatedAt"
  ],
  Trainings: [
    "TrainingID", "PersonnelID", "FullName", "Rank", "Department", "CourseName",
    "Category", "Organizer", "Location", "StartDate", "EndDate", "TotalHours",
    "CertificateNo", "Result", "AttachmentFileID", "Notes", "CreatedBy", "CreatedAt", "UpdatedAt"
  ],
  PersonalInfo: ["PersonnelID", "BirthDate", "SportsColor", "ShirtT", "ShirtJacket", "ShirtPolo", "UpdatedAt", "ShirtNumber", "ShirtBackText"],
  Positions: ["PositionID", "PositionNo", "Position", "Department", "Notes", "CreatedAt", "UpdatedAt"],
  RiotPositions: ["RiotPositionID", "RiotPositionNo", "Position", "Notes", "CreatedAt", "UpdatedAt"],
  CallSigns: ["CallSignID", "CallSign", "Notes", "CreatedAt", "UpdatedAt"],
  SalaryScales: ["ScaleID", "Level", "Step", "Amount", "CreatedAt", "UpdatedAt"],
  Stations: ["StationID", "StationName", "PatrolUnit", "Latitude", "Longitude", "LocationDetail", "HeadPersonnelID", "Notes", "CreatedAt", "UpdatedAt"],
  StationMembers: ["StationID", "PersonnelID", "AddedAt"],
  Permissions: ["PersonnelID", "Role", "UpdatedAt", "UpdatedBy"],
  AuditLogs: ["LogID", "Timestamp", "UserID", "Username", "Role", "Action", "Target", "Details"]
};

// ข้อมูลส่วนตัวที่เก็บแยกในตาราง PersonalInfo
// ข้อมูลสถานีที่ตั้งค่าได้ (เก็บในชีต Settings เป็นคู่คีย์-ค่า)
const STATION_TEXT_KEYS_ = [
  "STATION_NAME", "ADDRESS_NO", "MOO", "SOI", "ROAD", "TAMBON", "AMPHUR", "PROVINCE", "ZIPCODE",
  "PHONE", "FAX", "WEBSITE", "LINE_ID", "TWITTER", "FACEBOOK", "INSTAGRAM", "TIKTOK",
  "FISCAL_YEAR", "COMMANDER_NAME", "COMMANDER_POS", "LATITUDE", "LONGITUDE", "APP_NAME"
];
const APP_NAME_MAX_LENGTH_ = 60;
// รหัสผ่านผู้ดูแลระบบ: เก็บในชีต Settings คีย์ ADMIN_PASS_admin1 ในรูปแบบ salt$hash (ไม่เก็บรหัสผ่านจริง)
const ADMIN_PASS_PREFIX_ = "ADMIN_PASS_";
const ADMIN_PASS_LENGTH_ = 4;
const STATION_LOGO_KEY_ = "LOGO_FILE_ID";
const ADMIN_NAME_PREFIX_ = "ADMIN_NAME_"; // คีย์ในชีต Settings เช่น ADMIN_NAME_admin1
const ADMIN_NAME_MAX_LENGTH_ = 40;
const LOGO_MAX_BASE64_LENGTH_ = 2800000; // ประมาณ 2 MB
const LOGO_MIME_TYPES_ = ["image/png", "image/jpeg", "image/webp", "image/gif"];

const PERSONAL_KEYS_ = ["BirthDate", "SportsColor", "ShirtT", "ShirtJacket", "ShirtPolo", "ShirtNumber", "ShirtBackText"];

// ข้อมูลการอบรมของกำลังพล (แท็บ "ข้อมูลการอบรม"): หลักสูตร, รุ่นที่, สถาบันที่อบรม, ปี พ.ศ. (ระบุเฉพาะปี 4 หลัก)
// เพิ่มได้ไม่จำกัดต่อ 1 คน เก็บในคอลัมน์ ProfileTrainingsJSON ของชีต Personnel
const PROFILE_TRAINING_YEAR_PATTERN_ = /^\d{4}$/;
const PROFILE_TRAINING_YEAR_MIN_ = 2400; // พ.ศ.
const PROFILE_TRAINING_YEAR_MAX_ = 2700; // พ.ศ.

// ตรวจและทำความสะอาดรายการอบรมก่อนบันทึก คืน { items, error }
function sanitizeProfileTrainings_(raw) {
  if (!Array.isArray(raw)) return { items: [], error: "" };
  const items = [];
  for (let i = 0; i < raw.length; i++) {
    const r = raw[i] || {};
    const item = {
      CourseName: String(r.CourseName || "").trim().slice(0, 200),
      BatchNo: String(r.BatchNo || "").trim().slice(0, 40),
      Organizer: String(r.Organizer || "").trim().slice(0, 200),
      Year: String(r.Year || "").trim()
    };
    if (!item.CourseName && !item.BatchNo && !item.Organizer && !item.Year) continue;
    if (item.Year) {
      const y = Number(item.Year);
      if (!PROFILE_TRAINING_YEAR_PATTERN_.test(item.Year) || y < PROFILE_TRAINING_YEAR_MIN_ || y > PROFILE_TRAINING_YEAR_MAX_) {
        return { items: [], error: `ปีของหลักสูตร "${item.CourseName || "ลำดับที่ " + (i + 1)}" ต้องเป็นปี พ.ศ. 4 หลัก` };
      }
    }
    items.push(item);
  }
  return { items: items, error: "" };
}

// เลขตำแหน่งเริ่มต้น (ใช้เมื่อชีต Positions ยังว่าง) แก้ไขหรือนำเข้าเพิ่มได้ภายหลัง
const DEFAULT_POSITIONS_ = [
  ["P-01", "ผู้กำกับการ", "อำนวยการ"],
  ["P-02", "รองผู้กำกับการ", "อำนวยการ"],
  ["P-03", "สารวัตร ป้องกันปราบปราม (สวป.)", "ป้องกันปราบปราม"],
  ["P-04", "รอง สวป.", "ป้องกันปราบปราม"],
  ["P-05", "สารวัตรสืบสวน", "สืบสวน"],
  ["P-06", "รองสารวัตรสืบสวน", "สืบสวน"],
  ["P-07", "สารวัตรสอบสวน", "สอบสวน"],
  ["P-08", "รองสารวัตรสอบสวน", "สอบสวน"],
  ["P-09", "สารวัตรจราจร", "จราจร"],
  ["P-10", "รองสารวัตรจราจร", "จราจร"]
];

// ==================== CLOUDFLARE API BRIDGE ====================
// Cloudflare Pages จะเรียก endpoint นี้ผ่าน Cloudflare Pages Functions
// ตั้งค่า Script Property ชื่อ CLOUDFLARE_API_KEY ให้ตรงกับ Cloudflare Secret API_SHARED_SECRET
const CLOUDFLARE_RPC_ACTIONS_ = [
  "login", "loginGuest", "logout", "touchSession",
  "getAppData", "getBootstrapData", "getPublicStationInfo",
  "listPermissions", "setPersonnelRole", "listAuditLogs",
  "listPersonnel", "savePersonnel", "deletePersonnel", "importPersonnelBatch",
  "listLeaves", "saveLeave", "deleteLeave",
  "listTrainings", "saveTraining", "deleteTraining", "saveTrainingCourse", "deleteTrainingCourse",
  "listPositions", "savePosition", "deletePosition",
  "saveRiotPosition", "deleteRiotPosition", "saveCallSign", "deleteCallSign",
  "saveSalaryScale", "deleteSalaryScale", "importSalaryScales",
  "listStations", "saveStation", "deleteStation", "uploadAttachment", "getDriveImageDataUrl",
  "getSettings", "saveSettings", "saveAdminPhoto", "removeAdminPhoto",
  "saveAdminPasswords", "saveAdminNames", "saveStationLogo", "removeStationLogo"
];

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const configuredKey = PropertiesService.getScriptProperties().getProperty("CLOUDFLARE_API_KEY");
    if (!configuredKey || !body.apiKey || String(body.apiKey) !== String(configuredKey)) {
      return ContentService.createTextOutput(JSON.stringify({ __rpcError: true, message: "ไม่ได้รับอนุญาตให้เรียก API" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const action = String(body.action || "");
    const args = Array.isArray(body.args) ? body.args : [];
    if (CLOUDFLARE_RPC_ACTIONS_.indexOf(action) === -1) {
      return ContentService.createTextOutput(JSON.stringify({ __rpcError: true, message: "ไม่อนุญาตให้เรียกฟังก์ชันนี้" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (args.length > 12) {
      return ContentService.createTextOutput(JSON.stringify({ __rpcError: true, message: "จำนวนพารามิเตอร์เกินกำหนด" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const rpcFunction = globalThis[action];
    if (typeof rpcFunction !== "function") throw new Error("ไม่พบฟังก์ชัน API ที่ร้องขอ");
    const result = rpcFunction.apply(null, args);
    return ContentService.createTextOutput(JSON.stringify(result === undefined ? null : result))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      __rpcError: true,
      message: String(err && err.message ? err.message : err)
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

// ==================== WEB APP ENTRY POINT ====================
function doGet(e) {
  const template = HtmlService.createTemplateFromFile("Index");
  template.appUrl = (WEB_APP_URL && WEB_APP_URL !== "XXX") ? WEB_APP_URL : "";
  return template.evaluate()
    .setTitle("KTB Police HR | ระบบบริหารจัดการกำลังพลเจ้าหน้าที่ตำรวจ")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT)
    .addMetaTag("viewport", "width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no");
}

// ==================== SYSTEM SETUP ====================
/**
 * ตรวจสอบและสร้าง Sheet พร้อมหัวตารางอัตโนมัติ
 * สามารถเรียกซ้ำได้โดยไม่ลบหรือเขียนทับข้อมูลเดิม
 */
function setupSystem() {
  const ss = getSpreadsheet_();
  const existingSheets = ss.getSheets().map(s => s.getName());

  Object.keys(SHEET_SCHEMAS).forEach(sheetName => {
    const headers = SHEET_SCHEMAS[sheetName];
    let sheet;
    if (existingSheets.indexOf(sheetName) === -1) {
      sheet = ss.insertSheet(sheetName);
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length)
        .setBackground("#0f2a4a")
        .setFontColor("#e9c96a")
        .setFontWeight("bold");
      sheet.setFrozenRows(1);
    } else {
      sheet = ss.getSheetByName(sheetName);
      const lastCol = sheet.getLastColumn();
      if (lastCol === 0) {
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        sheet.setFrozenRows(1);
      } else {
        // เพิ่มคอลัมน์ใหม่ที่ยังไม่มีในชีตเดิมโดยไม่ลบข้อมูลเดิม
        const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
        const missing = headers.filter(h => currentHeaders.indexOf(h) === -1);
        if (missing.length > 0) {
          sheet.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
          sheet.getRange(1, lastCol + 1, 1, missing.length)
            .setBackground("#0f2a4a")
            .setFontColor("#e9c96a")
            .setFontWeight("bold");
        }
      }
    }
  });

  // ตั้งค่าเริ่มต้นใน Settings หากยังไม่มีข้อมูล
  const settingsSheet = ss.getSheetByName("Settings");
  if (settingsSheet.getLastRow() <= 1) {
    const now = nowStr_();
    const defaults = [
      ["STATION_NAME", "สถานีตำรวจภูธร KTB", "ชื่อสถานีตำรวจ / หน่วยงาน", now, "SYSTEM"],
      ["PROVINCE", "กรุงเทพมหานคร", "จังหวัด", now, "SYSTEM"],
      ["PHONE", "02-000-0000", "เบอร์โทรศัพท์กลาง", now, "SYSTEM"],
      ["FISCAL_YEAR", String(new Date().getFullYear() + 543), "ปีงบประมาณ (พ.ศ.)", now, "SYSTEM"],
      ["COMMANDER_NAME", "พ.ต.อ. สมชาย ใจดี", "ผู้บังคับบัญชาลงนามรายงาน", now, "SYSTEM"],
      ["COMMANDER_POS", "ผู้กำกับการสถานีตำรวจ", "ตำแหน่งผู้ลงนามรายงาน", now, "SYSTEM"],
      ["DEFAULT_VACATION_QUOTA", "10", "สิทธิ์ลาพักผ่อนประจำปี (วัน)", now, "SYSTEM"],
      ["DEFAULT_PERSONAL_QUOTA", "10", "สิทธิ์ลากิจส่วนตัวประจำปี (วัน)", now, "SYSTEM"],
      ["DEFAULT_SICK_QUOTA", "30", "สิทธิ์ลาป่วยประจำปี (วัน)", now, "SYSTEM"],
      ["LATITUDE", "", "ละติจูดสถานี (แผนที่สถานที่)", now, "SYSTEM"],
      ["LONGITUDE", "", "ลองจิจูดสถานี (แผนที่สถานที่)", now, "SYSTEM"]
    ];
    settingsSheet.getRange(2, 1, defaults.length, 5).setValues(defaults);
  }

  // ตั้งค่าเลขตำแหน่งเริ่มต้นหากชีต Positions ยังว่าง
  const positionSheet = ss.getSheetByName("Positions");
  if (positionSheet && positionSheet.getLastRow() <= 1) {
    const nowP = nowStr_();
    const seeds = DEFAULT_POSITIONS_.map((x, i) => [
      "PSN-DEFAULT-" + String(i + 1).padStart(3, "0"), x[0], x[1], x[2],
      "ค่าเริ่มต้น กรุณาตรวจสอบและแก้ไขให้ตรงกับหน่วยงาน", nowP, nowP
    ]);
    positionSheet.getRange(2, 1, seeds.length, seeds[0].length).setValues(seeds);
  }

  // กำหนดสิทธิ์เริ่มต้น (เจ้าหน้าที่) ให้กำลังพลที่ยังไม่มี
  ensurePermissionRows_();

  // ลบ Sheet1 เริ่มต้นหากว่างเปล่าและมีชีตอื่นแล้ว
  const sheet1 = ss.getSheetByName("Sheet1");
  if (sheet1 && ss.getSheets().length > 1 && sheet1.getLastRow() === 0) {
    ss.deleteSheet(sheet1);
  }

  return { success: true, message: "ตั้งค่าโครงสร้างฐานข้อมูล KTB Police HR เรียบร้อยแล้ว" };
}

// ==================== CORE HELPERS ====================
function getSpreadsheet_() {
  if (!SHEET_ID || SHEET_ID === "XXX") {
    throw new Error("กรุณาตั้งค่า SHEET_ID ในไฟล์ Code.gs ก่อนใช้งาน");
  }
  return SpreadsheetApp.openById(SHEET_ID);
}

function getDriveFolder_() {
  if (!FOLDER_ID || FOLDER_ID === "XXX") {
    throw new Error("กรุณาตั้งค่า FOLDER_ID ในไฟล์ Code.gs ก่อนใช้งาน");
  }
  return DriveApp.getFolderById(FOLDER_ID);
}

// ตัวเลขในข้อความแจ้งเตือน เช่น 12,000
function formatNumber_(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function nowStr_() {
  return Utilities.formatDate(new Date(), TIMEZONE, "yyyy-MM-dd HH:mm:ss");
}

function formatThaiShortDate_(val) {
  if (!val) return "";
  const months = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  let d = null;
  if (val instanceof Date) {
    d = val;
  } else {
    const s = String(val).trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m) {
      d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    } else {
      const parsed = new Date(s);
      if (!isNaN(parsed.getTime())) d = parsed;
    }
  }
  if (!d || isNaN(d.getTime())) return String(val);
  const day = d.getDate();
  const month = months[d.getMonth()] || "";
  const yearBE2 = String((d.getFullYear() + 543) % 100).padStart(2, "0");
  return `${day} ${month} ${yearBE2}`;
}

function normalizePhone_(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("66") && digits.length >= 10) {
    return "0" + digits.slice(2);
  }
  if (!digits.startsWith("0")) {
    return "0" + digits;
  }
  return digits;
}

function generateId_(prefix) {
  const ts = Utilities.formatDate(new Date(), TIMEZONE, "yyyyMMddHHmmss");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${ts}-${rand}`;
}

function sanitizeCell_(val) {
  if (val === null || val === undefined) return "";
  let s = String(val);
  // ป้องกัน Formula Injection
  if (/^[=+\-@\t\r]/.test(s)) {
    s = "'" + s;
  }
  return s;
}

function readSheetObjects_(sheetName, keepTime) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data[0];
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      let val = data[i][j];
      if (val instanceof Date) {
        val = Utilities.formatDate(val, TIMEZONE, keepTime ? "yyyy-MM-dd HH:mm:ss" : "yyyy-MM-dd");
      }
      obj[headers[j]] = val;
    }
    rows.push(obj);
  }
  return rows;
}

// อ่านชื่อหัวตารางจริงในชีต (ตามลำดับคอลัมน์ที่มีอยู่จริง)
function getSheetHeaders_(sheet) {
  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) return [];
  return sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim());
}

// ตรวจว่าชีตมีอยู่และมีหัวตารางครบตาม SHEET_SCHEMAS ถ้าขาดจะเพิ่มต่อท้าย (ไม่ลบข้อมูลเดิม)
function ensureSheetHeaders_(sheetName) {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) sheet = ss.insertSheet(sheetName);
  const headers = SHEET_SCHEMAS[sheetName];
  const current = getSheetHeaders_(sheet);
  if (current.length === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#0f2a4a").setFontColor("#e9c96a").setFontWeight("bold");
    sheet.setFrozenRows(1);
  } else {
    const missing = headers.filter(h => current.indexOf(h) === -1);
    if (missing.length > 0) {
      const startCol = current.length + 1;
      sheet.getRange(1, startCol, 1, missing.length).setValues([missing]);
      sheet.getRange(1, startCol, 1, missing.length).setBackground("#0f2a4a").setFontColor("#e9c96a").setFontWeight("bold");
    }
  }
  return sheet;
}

// เขียนตามชื่อหัวตารางจริง ไม่ใช่ตามลำดับใน Schema (ป้องกันข้อมูลลงผิดคอลัมน์)
function appendSheetObject_(sheetName, obj) {
  const sheet = ensureSheetHeaders_(sheetName);
  const headers = getSheetHeaders_(sheet);
  const row = headers.map(h => sanitizeCell_(obj[h] !== undefined ? obj[h] : ""));
  sheet.appendRow(row);
}

function updateSheetObjectById_(sheetName, idCol, idVal, updates) {
  ensureSheetHeaders_(sheetName);
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(sheetName);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return false;
  const headers = data[0];
  const idIdx = headers.indexOf(idCol);
  if (idIdx === -1) return false;

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idIdx]) === String(idVal)) {
      const rowValues = headers.map((h, idx) => {
        if (Object.prototype.hasOwnProperty.call(updates, h)) {
          return sanitizeCell_(updates[h]);
        }
        return idx < data[i].length ? data[i][idx] : "";
      });
      sheet.getRange(i + 1, 1, 1, headers.length).setValues([rowValues]);
      return true;
    }
  }
  return false;
}

function deleteSheetRowById_(sheetName, idCol, idVal) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(sheetName);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return false;
  const idIdx = data[0].indexOf(idCol);
  if (idIdx === -1) return false;
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idIdx]) === String(idVal)) {
      sheet.deleteRow(i + 1);
      return true;
    }
  }
  return false;
}

// บันทึกการใช้งาน: เก็บเฉพาะการเข้าและออกจากระบบ (ไม่บันทึกการกระทำอื่น)
const AUDIT_KEEP_ACTIONS_ = ["LOGIN", "LOGOUT"];
function writeAuditLog_(user, action, target, details) {
  if (AUDIT_KEEP_ACTIONS_.indexOf(action) === -1) return;
  try {
    appendSheetObject_("AuditLogs", {
      LogID: generateId_("LOG"),
      Timestamp: nowStr_(),
      UserID: user ? user.userId : "SYSTEM",
      Username: user ? (user.fullName || user.username) : "SYSTEM",
      Role: user ? user.role : "SYSTEM",
      Action: action,
      Target: target || "",
      Details: details || ""
    });
  } catch (err) {
    // ไม่ให้ Audit Log ทำให้ Flow หลักล้มเหลว
  }
}

// ==================== ชื่อผู้ดูแลระบบ ====================
// ชื่อที่ตั้งไว้ของ admin ถ้ายังไม่ตั้งใช้ชื่อบัญชี
function adminName_(username, map) {
  const settings = map || settingsMap_();
  return String(settings[ADMIN_NAME_PREFIX_ + username] || "").trim() || username;
}

// ==================== รูปภาพประจำตัวผู้ดูแลระบบ ====================
const ADMIN_PHOTO_FOLDER_ID_ = "1hF10inKUHGu9GQNNL2AqE42SLbDSB4M0"; // โฟลเดอร์ Google Drive ที่เก็บรูปประจำตัว
const ADMIN_PHOTO_KEY_PREFIX_ = "ADMIN_PHOTO_"; // คีย์ใน Settings เช่น ADMIN_PHOTO_admin1 เก็บรหัสไฟล์รูป
const ADMIN_PHOTO_MAX_BASE64_LENGTH_ = 1400000; // ประมาณ 1 MB

// รูปประจำตัวเป็น data URL สำหรับหน้าเข้าสู่ระบบ (ไม่มีรูป หรืออ่านไม่ได้ให้คืนค่าว่าง)
function adminPhotoDataUrl_(fileId) {
  if (!fileId) return "";
  try {
    const blob = DriveApp.getFileById(String(fileId)).getBlob();
    return `data:${blob.getContentType()};base64,${Utilities.base64Encode(blob.getBytes())}`;
  } catch (err) {
    return "";
  }
}

// ย้ายไฟล์รูปเก่าไปถังขยะ (ไม่ลบถาวร) เมื่อมีการเปลี่ยนหรือลบรูป
function trashAdminPhotoFile_(fileId) {
  if (!fileId) return;
  try { DriveApp.getFileById(String(fileId)).setTrashed(true); } catch (err) {}
}

// อัปโหลดรูปประจำตัวของผู้ดูแลระบบ (แอดมินเท่านั้น) รูปเก่าจะถูกแทนที่
function saveAdminPhoto(token, username, base64Data, mimeType) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  const u = String(username || "").trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(ADMIN_ACCOUNTS_, u)) return { success: false, message: "ไม่พบบัญชีผู้ดูแลระบบ" };
  if (!base64Data) return { success: false, message: "ไม่พบไฟล์รูปภาพ" };
  if (LOGO_MIME_TYPES_.indexOf(mimeType) === -1) return { success: false, message: "รองรับเฉพาะไฟล์ PNG, JPG, WEBP หรือ GIF" };
  if (String(base64Data).length > ADMIN_PHOTO_MAX_BASE64_LENGTH_) return { success: false, message: "รูปประจำตัวต้องมีขนาดไม่เกิน 1 MB" };

  const folder = DriveApp.getFolderById(ADMIN_PHOTO_FOLDER_ID_);
  const blob = Utilities.newBlob(Utilities.base64Decode(base64Data), mimeType, `photo_${u}_${Date.now()}`);
  const file = folder.createFile(blob);

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const key = ADMIN_PHOTO_KEY_PREFIX_ + u;
    const oldId = settingsMap_()[key];
    writeSettingValues_({ [key]: file.getId() }, user.username);
    trashAdminPhotoFile_(oldId);
    writeAuditLog_(user, "UPDATE_SETTINGS", "ADMIN_PHOTO", "อัปเดตรูปประจำตัว " + u);
    return { success: true, fileId: file.getId(), message: "บันทึกรูปประจำตัวเรียบร้อยแล้ว" };
  } finally {
    lock.releaseLock();
  }
}

// ลบรูปประจำตัวของผู้ดูแลระบบ (แอดมินเท่านั้น)
function removeAdminPhoto(token, username) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  const u = String(username || "").trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(ADMIN_ACCOUNTS_, u)) return { success: false, message: "ไม่พบบัญชีผู้ดูแลระบบ" };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const key = ADMIN_PHOTO_KEY_PREFIX_ + u;
    const oldId = settingsMap_()[key];
    writeSettingValues_({ [key]: "" }, user.username);
    trashAdminPhotoFile_(oldId);
    writeAuditLog_(user, "UPDATE_SETTINGS", "ADMIN_PHOTO", "ลบรูปประจำตัว " + u);
    return { success: true, message: "ลบรูปประจำตัวเรียบร้อยแล้ว" };
  } finally {
    lock.releaseLock();
  }
}

// ตั้งรหัสผ่านของ admin1-6 (แอดมินเท่านั้น) ช่องที่เว้นว่างคือไม่เปลี่ยน
function saveAdminPasswords(token, passwords) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  const input = passwords || {};
  const updates = {};
  const keys = Object.keys(ADMIN_ACCOUNTS_);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const pw = input[k] === undefined || input[k] === null ? "" : String(input[k]);
    if (!pw) continue;
    if (pw.length !== ADMIN_PASS_LENGTH_) {
      return { success: false, message: "รหัสผ่านของ " + k + " ต้องมี " + ADMIN_PASS_LENGTH_ + " ตัวอักษร" };
    }
    const salt = Utilities.getUuid().replace(/-/g, "").slice(0, 16);
    updates[ADMIN_PASS_PREFIX_ + k] = salt + "$" + hashAdminPassword_(salt, pw);
  }
  if (Object.keys(updates).length === 0) return { success: false, message: "ไม่มีรหัสผ่านใหม่ที่ต้องบันทึก" };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    writeSettingValues_(updates, user.username);
    writeAuditLog_(user, "UPDATE_SETTINGS", "ADMIN_PASS", "เปลี่ยนรหัสผ่านผู้ดูแลระบบ");
    return { success: true, message: "บันทึกรหัสผ่านผู้ดูแลระบบเรียบร้อยแล้ว" };
  } finally {
    lock.releaseLock();
  }
}

function saveAdminNames(token, names) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  const input = names || {};
  const clean = {};
  const keys = Object.keys(ADMIN_ACCOUNTS_);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (input[k] === undefined) continue;
    const name = String(input[k] === null ? "" : input[k]).trim();
    if (name.length > ADMIN_NAME_MAX_LENGTH_) {
      return { success: false, message: "ชื่อของ " + k + " ต้องไม่เกิน " + ADMIN_NAME_MAX_LENGTH_ + " ตัวอักษร" };
    }
    clean[ADMIN_NAME_PREFIX_ + k] = name;
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    writeSettingValues_(clean, user.username);
    return { success: true, message: "บันทึกชื่อผู้ดูแลระบบเรียบร้อยแล้ว" };
  } finally {
    lock.releaseLock();
  }
}

// ==================== AUTHENTICATION & SESSION ====================
function login(username, password) {
  const u = String(username || "").trim().toLowerCase();
  const p = String(password || "");
  if (!u || !p) {
    return { success: false, message: "กรุณาเลือกบัญชีและกรอกรหัสผ่าน" };
  }
  if (!Object.prototype.hasOwnProperty.call(ADMIN_ACCOUNTS_, u)) {
    return { success: false, message: "ไม่พบบัญชีผู้ดูแลระบบ" };
  }

  const cache = CacheService.getScriptCache();
  const attemptKey = "LOGIN_FAIL_" + u.toUpperCase();
  const fails = Number(cache.get(attemptKey) || 0);
  if (fails >= MAX_LOGIN_ATTEMPTS) {
    return { success: false, message: "เข้าสู่ระบบผิดพลาดเกินกำหนด กรุณารอ 5 นาทีแล้วลองใหม่อีกครั้ง" };
  }

  if (!checkAdminPassword_(u, p)) {
    cache.put(attemptKey, String(fails + 1), LOCKOUT_SECONDS);
    return { success: false, message: "รหัสผ่านไม่ถูกต้อง" };
  }

  cache.remove(attemptKey);
  return issueSession_({
    userId: "SYS-" + u.toUpperCase(),
    username: u,
    fullName: adminName_(u),
    role: ROLE_ADMIN,
    personnelId: ""
  });
}

// เข้าใช้งานแบบบุคคลทั่วไป (ไม่ใช้รหัสผ่าน และใช้ได้เฉพาะการดูข้อมูล)
function loginGuest() {
  return issueSession_({
    userId: "GUEST",
    username: GUEST_USERNAME_,
    fullName: "บุคคลทั่วไป",
    role: ROLE_GUEST,
    personnelId: ""
  });
}

// ออก Token และบันทึก Session ไว้ใน Cache
function issueSession_(authUser) {
  const cache = CacheService.getScriptCache();
  const token = Utilities.getUuid() + "-" + Utilities.getUuid();
  authUser.lastActiveAt = Date.now();
  cache.put("SESSION_" + token, JSON.stringify(authUser), SESSION_TTL_SECONDS);
  writeAuditLog_(authUser, "LOGIN", "AUTH", "เข้าสู่ระบบสำเร็จ");
  // ห้ามส่งรหัสผ่านกลับไป
  return {
    success: true,
    token: token,
    user: {
      userId: authUser.userId,
      fullName: authUser.fullName,
      role: authUser.role,
      personnelId: authUser.personnelId
    }
  };
}

function logout(token) {
  if (token) {
    const cache = CacheService.getScriptCache();
    const raw = cache.get("SESSION_" + token);
    if (raw) {
      try {
        const u = JSON.parse(raw);
        u.fullName = adminName_(u.username);
        writeAuditLog_(u, "LOGOUT", "AUTH", "ออกจากระบบ");
      } catch (e) {}
    }
    cache.remove("SESSION_" + token);
  }
  return { success: true };
}

// หน้าเว็บส่งสัญญาณว่ายังใช้งานอยู่ (ต่ออายุ Session ตามการใช้งานจริง) ทุกบทบาท
function touchSession(token) {
  requireAuth_(token, READ_ROLES_);
  return { success: true };
}

function requireAuth_(token, allowedRoles) {
  if (!token) throw new Error("UNAUTHORIZED: กรุณาเข้าสู่ระบบก่อนใช้งาน");
  const cache = CacheService.getScriptCache();
  const raw = cache.get("SESSION_" + token);
  if (!raw) throw new Error("SESSION_EXPIRED: เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
  const user = JSON.parse(raw);
  // ไม่ได้ใช้งานเกินกำหนด: ลบ Session ทิ้งทันที
  if (user.lastActiveAt && Date.now() - Number(user.lastActiveAt) > SESSION_IDLE_SECONDS * 1000) {
    cache.remove("SESSION_" + token);
    throw new Error("SESSION_EXPIRED: เซสชันหมดอายุเนื่องจากไม่ได้ใช้งาน กรุณาเข้าสู่ระบบใหม่");
  }
  user.lastActiveAt = Date.now();
  // ยอมรับเฉพาะ Session ของบัญชี admin1-6 และบัญชีบุคคลทั่วไป (ตัด Session เจ้าหน้าที่/PIN เดิมทิ้ง)
  if (user.role !== ROLE_GUEST && !Object.prototype.hasOwnProperty.call(ADMIN_ACCOUNTS_, String(user.username))) {
    cache.remove("SESSION_" + token);
    throw new Error("SESSION_EXPIRED: เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
  }
  // ต่ออายุ Session เมื่อมีการใช้งาน
  cache.put("SESSION_" + token, JSON.stringify(user), SESSION_TTL_SECONDS);
  // บุคคลทั่วไปเรียกได้เฉพาะฟังก์ชันที่ระบุ GUEST ไว้ในสิทธิ์อย่างชัดเจนเท่านั้น (ฟังก์ชันอื่นทั้งหมดเป็นการเขียนหรือข้อมูลภายใน)
  if (user.role === ROLE_GUEST && (!allowedRoles || allowedRoles.indexOf(ROLE_GUEST) === -1)) {
    throw new Error("FORBIDDEN: คุณไม่มีสิทธิ์ดำเนินการนี้");
  }
  if (allowedRoles && allowedRoles.length > 0 && allowedRoles.indexOf(user.role) === -1) {
    throw new Error("FORBIDDEN: คุณไม่มีสิทธิ์ดำเนินการนี้");
  }
  return user;
}

// ==================== ROLES & PERMISSIONS ====================
function normalizeRole_(role) {
  const r = String(role || "").trim().toUpperCase();
  if (r === "HR") return ROLE_COMMANDER; // ข้อมูลสิทธิ์เดิม HR เทียบเท่าอำนวยการ
  return ROLE_LIST_.indexOf(r) !== -1 ? r : ROLE_OFFICER;
}

// เขียนแถวตามชื่อหัวตารางจริง
function rowFrom_(headers, obj) {
  return headers.map(h => sanitizeCell_(obj[h] !== undefined ? obj[h] : ""));
}

function setPermissionRow_(personnelId, role, byName) {
  const pid = String(personnelId);
  ensureSheetHeaders_("Permissions");
  const fields = { Role: normalizeRole_(role), UpdatedAt: nowStr_(), UpdatedBy: byName || "SYSTEM" };
  if (!updateSheetObjectById_("Permissions", "PersonnelID", pid, fields)) {
    appendSheetObject_("Permissions", Object.assign({ PersonnelID: pid }, fields));
  }
}

// กำหนดสิทธิ์เริ่มต้นเป็นเจ้าหน้าที่ให้กำลังพลทุกคนที่ยังไม่มีแถวสิทธิ์
function ensurePermissionRows_() {
  const sheet = ensureSheetHeaders_("Permissions");
  const headers = getSheetHeaders_(sheet);
  const have = {};
  readSheetObjects_("Permissions").forEach(r => { have[String(r.PersonnelID)] = true; });
  const now = nowStr_();
  const rows = [];
  readSheetObjects_("Personnel").forEach(p => {
    const pid = String(p.PersonnelID || "");
    if (!pid || have[pid]) return;
    have[pid] = true;
    rows.push(rowFrom_(headers, { PersonnelID: pid, Role: ROLE_OFFICER, UpdatedAt: now, UpdatedBy: "SYSTEM" }));
  });
  if (rows.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, headers.length).setValues(rows);
  }
  return rows.length;
}

function listPermissions(token) {
  requireAuth_(token, ADMIN_ROLES_);
  const roleMap = {};
  readSheetObjects_("Permissions").forEach(r => { roleMap[String(r.PersonnelID)] = normalizeRole_(r.Role); });
  const rows = readSheetObjects_("Personnel").map(p => {
    const pid = String(p.PersonnelID);
    return {
      PersonnelID: pid,
      Rank: String(p.Rank || ""),
      FirstName: String(p.FirstName || ""),
      LastName: String(p.LastName || ""),
      Position: String(p.Position || ""),
      Status: String(p.Status || "ACTIVE"),
      Role: roleMap[pid] || ROLE_OFFICER
    };
  });
  return { success: true, data: rows };
}

function setPersonnelRole(token, personnelId, role) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  const pid = String(personnelId || "");
  const newRole = normalizeRole_(role);
  if (user.personnelId && String(user.personnelId) === pid && newRole !== ROLE_ADMIN) {
    return { success: false, message: "ไม่สามารถลดสิทธิ์ของตนเองได้" };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const person = readSheetObjects_("Personnel").find(p => String(p.PersonnelID) === pid);
    if (!person) return { success: false, message: "ไม่พบข้อมูลกำลังพล" };
    setPermissionRow_(pid, newRole, user.username);
    writeAuditLog_(user, "SET_ROLE", pid, newRole);
    return { success: true, message: "บันทึกสิทธิ์เรียบร้อยแล้ว" };
  } finally {
    lock.releaseLock();
  }
}

// บันทึกการเปิดหน้าต่าง ๆ ของเจ้าหน้าที่ (แอดมินไม่ถูกบันทึก)
function logPageView(token, page, title) {
  const user = requireAuth_(token, ROLE_LIST_);
  writeAuditLog_(user, "VIEW_PAGE", String(page || "").slice(0, 60), String(title || "").slice(0, 120));
  return { success: true };
}

// เขียนสิทธิ์ของกำลังพลที่นำเข้าเป็นชุดเดียว (ลดจำนวนการอ่านชีต)
function writeBulkRoles_(permTargets, now) {
  if (permTargets.length > 0) {
    const pSheet = ensureSheetHeaders_("Permissions");
    const pH = getSheetHeaders_(pSheet);
    const pRows = permTargets.map(pid => rowFrom_(pH, { PersonnelID: pid, Role: ROLE_OFFICER, UpdatedAt: now, UpdatedBy: "IMPORT" }));
    pSheet.getRange(pSheet.getLastRow() + 1, 1, pRows.length, pH.length).setValues(pRows);
  }
}

// ==================== DASHBOARD & BOOTSTRAP ====================
// สรุปตัวเลขภาพรวม (คำนวณจากข้อมูลที่โหลดมาแล้ว ไม่อ่านชีตซ้ำ)
function buildStats_(personnelRaw, leaves, trainings) {
  const activePersonnel = personnelRaw.filter(p => p.Status !== "INACTIVE");
  const today = Utilities.formatDate(new Date(), TIMEZONE, "yyyy-MM-dd");

  // นับกำลังพลเป็นรายบุคคล (คนเดียวกันที่ทั้งลาและอบรมวันนี้นับครั้งเดียว)
  const activeIds = {};
  activePersonnel.forEach(p => { activeIds[String(p.PersonnelID)] = true; });
  const leaveIds = {};
  leaves.forEach(l => {
    const pid = String(l.PersonnelID);
    if (l.StartDate <= today && l.EndDate >= today && activeIds[pid]) leaveIds[pid] = true;
  });
  const trainingIds = {};
  trainings.forEach(t => {
    const pid = String(t.PersonnelID);
    if (t.StartDate <= today && t.EndDate >= today && activeIds[pid]) trainingIds[pid] = true;
  });
  // ไปช่วยราชการ / มาช่วยราชการ (เฉพาะกำลังพลที่ใช้งานอยู่)
  const secondedOutPersonnel = activePersonnel.filter(p => p.ServiceStatus === "SECONDED_OUT").length;
  const secondedInPersonnel = activePersonnel.filter(p => p.ServiceStatus === "SECONDED_IN").length;
  const onLeaveToday = leaves.filter(l => l.StartDate <= today && l.EndDate >= today).length;
  const totalTrainingHours = trainings.reduce((acc, t) => acc + (Number(t.TotalHours) || 0), 0);

  // สรุปการอบรมตามหมวดหมู่ และหลักสูตรที่อบรมล่าสุด (นับผู้เข้าอบรมต่อหลักสูตร)
  const trainingCategoryCounts = {};
  const courseMap = {};
  trainings.forEach(t => {
    const cat = t.Category || "ไม่ระบุหมวดหมู่";
    trainingCategoryCounts[cat] = (trainingCategoryCounts[cat] || 0) + 1;
    const key = [t.CourseName, t.Organizer, t.Location, t.StartDate, t.EndDate].map(x => String(x || "")).join("|");
    if (!courseMap[key]) {
      courseMap[key] = {
        CourseName: String(t.CourseName || ""),
        Category: String(cat),
        StartDate: String(t.StartDate || ""),
        EndDate: String(t.EndDate || ""),
        Participants: 0
      };
    }
    courseMap[key].Participants++;
  });
  const courseList = Object.keys(courseMap).map(k => courseMap[k]);
  courseList.sort((a, b) => (a.StartDate < b.StartDate ? 1 : a.StartDate > b.StartDate ? -1 : 0));
  // เฉพาะหลักสูตรที่เริ่มแล้ว ณ วันปัจจุบัน (ไม่รวมหลักสูตรที่ยังไม่ถึงกำหนด)
  const recentCourses = courseList.filter(c => c.StartDate && c.StartDate <= today).slice(0, 5);

  // สรุปกำลังพลตามสายงาน
  const deptCounts = {};
  activePersonnel.forEach(p => {
    const d = p.Department || "ไม่ระบุสายงาน";
    deptCounts[d] = (deptCounts[d] || 0) + 1;
  });

  // สรุปการลาตามประเภท
  const leaveTypeCounts = {};
  leaves.forEach(l => {
    const t = l.LeaveType || "อื่นๆ";
    leaveTypeCounts[t] = (leaveTypeCounts[t] || 0) + 1;
  });

  // รายชื่อกำลังพลที่ลาวันนี้ (นับแต่ละคนครั้งเดียว)
  const personById = {};
  personnelRaw.forEach(p => { personById[String(p.PersonnelID)] = p; });
  const leaveSeen = {};
  const leaveToday = [];
  leaves.forEach(l => {
    const pid = String(l.PersonnelID);
    if (!(l.StartDate <= today && l.EndDate >= today) || !activeIds[pid] || leaveSeen[pid]) return;
    leaveSeen[pid] = true;
    const p = personById[pid] || {};
    leaveToday.push({
      PersonnelID: pid,
      Rank: String(p.Rank || ""), FirstName: String(p.FirstName || ""), LastName: String(p.LastName || ""),
      Position: String(p.Position || ""), BirthDate: String(p.BirthDate || ""),
      LeaveType: String(l.LeaveType || ""), StartDate: String(l.StartDate || ""), EndDate: String(l.EndDate || "")
    });
  });

  // รายชื่อกำลังพลที่วันเกิดตรงกับวันนี้ (เทียบเดือนและวัน)
  const mmdd = today.slice(5);
  const todayYear = Number(today.slice(0, 4));
  const birthdayToday = activePersonnel
    .filter(p => /^\d{4}-\d{2}-\d{2}$/.test(String(p.BirthDate || "")) && String(p.BirthDate).slice(5) === mmdd)
    .map(p => ({
      PersonnelID: String(p.PersonnelID),
      Rank: String(p.Rank || ""), FirstName: String(p.FirstName || ""), LastName: String(p.LastName || ""),
      Position: String(p.Position || ""),
      BirthDate: String(p.BirthDate),
      Age: todayYear - Number(String(p.BirthDate).slice(0, 4))
    }));

  leaveToday.sort(comparePersonnel_);
  birthdayToday.sort(comparePersonnel_);

  return {
    today: today,
    leaveToday: leaveToday,
    birthdayToday: birthdayToday,
    totalPersonnel: activePersonnel.length,
    onLeaveToday: onLeaveToday,
    totalLeaves: leaves.length,
    totalTrainings: trainings.length,
    totalTrainingHours: totalTrainingHours,
    totalCourses: courseList.length,
    onLeavePersonnel: Object.keys(leaveIds).length,
    trainingPersonnel: Object.keys(trainingIds).length,
    secondedOutPersonnel: secondedOutPersonnel,
    secondedInPersonnel: secondedInPersonnel,
    // อยู่ปฏิบัติหน้าที่ = ทั้งหมด + มาช่วยราชการ - ไปช่วยราชการ - ลา - อบรม
    dutyPersonnel: Math.max(0, activePersonnel.length + secondedInPersonnel - secondedOutPersonnel - Object.keys(leaveIds).length - Object.keys(trainingIds).length),
    trainingCategoryCounts: trainingCategoryCounts,
    recentCourses: recentCourses,
    deptCounts: deptCounts,
    leaveTypeCounts: leaveTypeCounts
  };
}

function settingsMap_() {
  const settings = {};
  readSheetObjects_("Settings").forEach(r => {
    if (String(r.Key).indexOf(ADMIN_PASS_PREFIX_) === 0) return; // ไม่ส่งแฮชรหัสผ่านออกไปหน้าเว็บ
    settings[r.Key] = r.Value;
  });
  return settings;
}

// ตรวจรหัสผ่านผู้ดูแลระบบ: ถ้ายังไม่เคยตั้งรหัสใหม่ ใช้รหัสเดิมจากค่าคงที่ ADMIN_ACCOUNTS_
function hashAdminPassword_(salt, password) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ":" + password, Utilities.Charset.UTF_8);
  return bytes.map(b => ("0" + (b & 0xff).toString(16)).slice(-2)).join("");
}

function checkAdminPassword_(username, password) {
  const row = readSheetObjects_("Settings").find(r => String(r.Key) === ADMIN_PASS_PREFIX_ + username);
  const stored = row ? String(row.Value || "") : "";
  if (!stored) return password === ADMIN_ACCOUNTS_[username];
  const parts = stored.split("$");
  return parts.length === 2 && hashAdminPassword_(parts[0], password) === parts[1];
}

// รวมข้อมูลกำลังพลกับข้อมูลส่วนตัว (PersonalInfo) โดยรับแถวที่อ่านมาแล้ว
function buildPersonnelRows_(personnelRaw, personalRows) {
  const personal = {};
  personalRows.forEach(r => { personal[String(r.PersonnelID)] = r; });
  return personnelRaw.map(p => {
    p.Phone = normalizePhone_(p.Phone);
    const pi = personal[String(p.PersonnelID)];
    PERSONAL_KEYS_.forEach(k => {
      p[k] = pi ? (pi[k] !== undefined ? pi[k] : "") : (p[k] !== undefined ? p[k] : "");
    });
    return p;
  });
}

// ==================== การเรียงลำดับข้าราชการตำรวจ ====================
// 1) ยศ จากสูงไปต่ำ (พ.ต.อ. → ส.ต.ต.) 2) ตำแหน่งตามลำดับที่กำหนด 3) อายุ มากกว่าไปน้อยกว่า
const RANK_ORDER_ = ["พล.ต.อ.", "พล.ต.ท.", "พล.ต.ต.", "พล.ต.ร.", "พ.ต.อ.", "พ.ต.ท.", "พ.ต.ต.", "ร.ต.อ.", "ร.ต.ท.", "ร.ต.ต.", "ด.ต.", "จ.ส.ต.", "ส.ต.อ.", "ส.ต.ท.", "ส.ต.ต."];
const POSITION_ORDER_ = ["ผกก.", "รอง ผกก.ป.", "รอง ผกก.สส.", "รอง ผกก.(สอบสวน)", "สวป.", "สวป.(ชส.)", "สว.สส.", "สว.(สอบสวน)", "สว.อก.", "รอง สวป.", "รอง สว.สส.", "รอง สว.จร.", "รอง สว.(สอบสวน)", "รอง สว.(ป.)", "รอง สว.(สส.)", "รอง สว.(จร.)", "ผบ.หมู่"];
// ตัดช่องว่าง จุด และวงเล็บ เพื่อให้เทียบข้อความได้แม้พิมพ์ต่างกันเล็กน้อย
function sortKey_(text) { return String(text || "").replace(/[\s.()]/g, ""); }
function rankIndex_(rank) {
  const k = sortKey_(String(rank || "").replace(/หญิง/g, "")); // พ.ต.ต.หญิง ถือเท่ากับ พ.ต.ต.
  const i = RANK_ORDER_.findIndex(r => sortKey_(r) === k);
  return i === -1 ? RANK_ORDER_.length : i;
}
function positionIndex_(position) {
  const k = sortKey_(position);
  const i = POSITION_ORDER_.findIndex(x => sortKey_(x) === k);
  return i === -1 ? POSITION_ORDER_.length : i;
}
// วันเกิดที่รูปแบบถูกต้องเท่านั้น (yyyy-MM-dd) ที่ใช้เทียบอายุได้
function birthSortValue_(bd) {
  const s = String(bd || "");
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
}
function comparePersonnel_(a, b) {
  const r = rankIndex_(a.Rank) - rankIndex_(b.Rank);
  if (r !== 0) return r;
  const pos = positionIndex_(a.Position) - positionIndex_(b.Position);
  if (pos !== 0) return pos;
  const ba = birthSortValue_(a.BirthDate);
  const bb = birthSortValue_(b.BirthDate);
  if (ba && bb && ba !== bb) return ba < bb ? -1 : 1; // วันเกิดเก่ากว่า = อายุมากกว่า ขึ้นก่อน
  if (ba && !bb) return -1;
  if (!ba && bb) return 1;
  return String(a.FirstName || "").localeCompare(String(b.FirstName || ""), "th") ||
    String(a.LastName || "").localeCompare(String(b.LastName || ""), "th");
}

// เจ้าหน้าที่เห็นเฉพาะข้อมูลของตนเอง และไม่เห็นเลขบัตรประชาชน
function personnelForUser_(user, rows) {
  // บุคคลทั่วไปเห็นรายชื่อทั้งหมดแต่ไม่เห็นเลขบัตรประชาชนและรหัสไฟล์รูปประจำตัว
  if (user.role === ROLE_GUEST) return rows.slice().sort(comparePersonnel_).map(p => { const c = Object.assign({}, p); delete c.CitizenID; delete c.PhotoFileID; return c; });
  if (user.role !== ROLE_OFFICER) return rows.slice().sort(comparePersonnel_);
  return rows
    .filter(p => String(p.PersonnelID) === String(user.personnelId))
    .map(p => { const c = Object.assign({}, p); delete c.CitizenID; return c; });
}

// บุคคลทั่วไปไม่เห็นเหตุผลและข้อมูลติดต่อระหว่างลา
function leaveForUser_(user, leaves) {
  if (user.role !== ROLE_GUEST) return leaves;
  return leaves.map(l => { const c = Object.assign({}, l); delete c.Reason; delete c.ContactDuringLeave; return c; });
}

// รวมสถานที่ + รายชื่อสังกัด จากแถวที่อ่านมาแล้ว (ใช้ร่วมกับ listStations และ getAppData)
function buildStations_(stationRows, memberRows, personnelRaw) {
  const personnelMap = {};
  personnelRaw.forEach(p => { personnelMap[String(p.PersonnelID)] = p; });
  return stationRows.map(s => {
    const stationId = String(s.StationID);
    const staff = memberRows
      .filter(m => String(m.StationID) === stationId && personnelMap[String(m.PersonnelID)])
      .map(m => {
        const p = personnelMap[String(m.PersonnelID)];
        return {
          PersonnelID: String(p.PersonnelID),
          Rank: String(p.Rank || ""),
          FirstName: String(p.FirstName || ""),
          LastName: String(p.LastName || ""),
          Position: String(p.Position || ""),
          Department: String(p.Department || ""),
          BirthDate: String(p.BirthDate || ""),
          Phone: normalizePhone_(p.Phone)
        };
      });
    staff.sort(comparePersonnel_);
    const headId = String(s.HeadPersonnelID || "");
    const headValid = staff.some(x => x.PersonnelID === headId);
    return {
      StationID: stationId,
      StationName: String(s.StationName || ""),
      PatrolUnit: String(s.PatrolUnit || ""),
      Latitude: String(s.Latitude === undefined ? "" : s.Latitude),
      Longitude: String(s.Longitude === undefined ? "" : s.Longitude),
      LocationDetail: String(s.LocationDetail || ""),
      HeadPersonnelID: headValid ? headId : "",
      Notes: String(s.Notes || ""),
      StaffCount: staff.length,
      Staff: staff,
      CreatedAt: String(s.CreatedAt || ""),
      UpdatedAt: String(s.UpdatedAt || "")
    };
  });
}

// โหลดทุกอย่างที่หน้าหลักต้องใช้ในการเรียกเซิร์ฟเวอร์ครั้งเดียว (อ่านแต่ละชีตครั้งเดียว)
function getAppData(token) {
  const user = requireAuth_(token, READ_ROLES_);
  const userInfo = { userId: user.userId, fullName: user.fullName, role: user.role, personnelId: user.personnelId };
  const personnelRaw = readSheetObjects_("Personnel");
  // รวมข้อมูลส่วนตัว (วันเกิด) เข้ากับแถวกำลังพลก่อนคำนวณสถิติ
  const personnel = personnelForUser_(user, buildPersonnelRows_(personnelRaw, readSheetObjects_("PersonalInfo")));
  const settings = settingsMap_();
  userInfo.fullName = adminName_(user.username, settings);

  if (user.role === ROLE_OFFICER) {
    return { success: true, user: userInfo, settings: settings, stats: null, personnel: personnel,
      leaves: [], trainings: [], positions: [], riotPositions: [], callSigns: [], salaryScales: [], salaryLevels: [], stations: [] };
  }

  const leaves = readSheetObjects_("Leaves");
  const trainings = readSheetObjects_("Trainings");
  return {
    success: true,
    user: userInfo,
    settings: settings,
    stats: buildStats_(personnelRaw, leaves, trainings),
    personnel: personnel,
    leaves: leaveForUser_(user, leaves),
    trainings: trainings,
    positions: readSheetObjects_("Positions"),
    riotPositions: readSheetObjects_("RiotPositions"),
    callSigns: readSheetObjects_("CallSigns"),
    salaryScales: readSheetObjects_("SalaryScales"),
    salaryLevels: SALARY_LEVELS_,
    stations: buildStations_(readSheetObjects_("Stations"), readSheetObjects_("StationMembers"), personnelRaw)
  };
}

function getBootstrapData(token) {
  const user = requireAuth_(token, READ_ROLES_);
  const settings = settingsMap_();
  if (MANAGER_ROLES_.indexOf(user.role) === -1) {
    // เจ้าหน้าที่ไม่เห็นสรุปภาพรวมของทั้งสถานี
    return {
      success: true,
      user: { userId: user.userId, fullName: user.fullName, role: user.role, personnelId: user.personnelId },
      settings: settings,
      stats: null
    };
  }
  const personnelRaw = readSheetObjects_("Personnel");
  buildPersonnelRows_(personnelRaw, readSheetObjects_("PersonalInfo"));
  const leaves = readSheetObjects_("Leaves");
  const trainings = readSheetObjects_("Trainings");
  return {
    success: true,
    user: { userId: user.userId, fullName: user.fullName, role: user.role, personnelId: user.personnelId },
    settings: settings,
    stats: buildStats_(personnelRaw, leaves, trainings)
  };
}

// ==================== PERSONNEL MANAGEMENT ====================
// ตรวจฟิลด์ของกำลังพลรอบแรก (สถานะปฏิบัติหน้าที่ อัตราเงินเดือน กองร้อยควบคุมฝูงชน หน้าที่พิเศษ)
// คืนข้อความผิดพลาด หรือ "" หากผ่าน และทำความสะอาดค่าใน payload ก่อนบันทึก
function validatePersonnelRound1_(payload) {
  if (payload.ServiceStatus !== undefined) {
    const st = String(payload.ServiceStatus || "ON_DUTY");
    if (SERVICE_STATUS_LIST_.indexOf(st) === -1) return "สถานะปฏิบัติหน้าที่ไม่ถูกต้อง";
    payload.ServiceStatus = st;
    if (st === "ON_DUTY") {
      payload.SecondFromUnit = "";
      payload.SecondToUnit = "";
      payload.SecondStartDate = "";
      payload.SecondEndDate = "";
    } else {
      const isOut = st === "SECONDED_OUT";
      const from = isOut ? "" : String(payload.SecondFromUnit || "").trim();
      const to = isOut ? String(payload.SecondToUnit || "").trim() : "";
      const start = String(payload.SecondStartDate || "").trim();
      if (isOut && (!to || !start)) return "กรุณากรอกหน่วยปลายทางและวันที่เริ่มให้ครบ";
      if (!isOut && (!from || !start)) return "กรุณากรอกหน่วยต้นทางและวันที่เริ่มให้ครบ";
      payload.SecondFromUnit = from;
      payload.SecondToUnit = to;
      payload.SecondStartDate = start;
      payload.SecondEndDate = String(payload.SecondEndDate || "").trim();
    }
  }
  if (payload.SalaryAmount !== undefined) {
    const amt = String(payload.SalaryAmount || "").trim();
    if (amt && !SALARY_AMOUNT_PATTERN_.test(amt)) return "จำนวนเงินเดือนต้องเป็นตัวเลขไม่เกิน 5 หลัก";
    payload.SalaryAmount = amt;
  }
  if (payload.SalaryRate !== undefined) {
    const lvl = String(payload.SalaryRate || "").trim();
    if (lvl && SALARY_LEVELS_.indexOf(lvl) === -1) return "อัตราเงินเดือนไม่ถูกต้อง";
    payload.SalaryRate = lvl;
  }
  if (payload.SalaryStep !== undefined) {
    const stp = String(payload.SalaryStep || "").trim();
    if (stp && !/^\d+(\.\d)?$/.test(stp)) return "ขั้นเงินเดือนไม่ถูกต้อง";
    payload.SalaryStep = stp;
  }
  if (payload.RiotCompany !== undefined) {
    const isRiot = payload.RiotCompany === "YES";
    payload.RiotCompany = isRiot ? "YES" : "";
    if (isRiot) {
      const no = String(payload.RiotPositionNo || "").trim();
      if (!no) return "กรุณาเลือกตำแหน่งในกองร้อยควบคุมฝูงชน";
      const pos = readSheetObjects_("RiotPositions").find(r => String(r.RiotPositionNo).trim() === no);
      if (!pos) return "ไม่พบตำแหน่งกองร้อยควบคุมฝูงชนที่เลือก";
      const holder = readSheetObjects_("Personnel").find(p =>
        p.RiotCompany === "YES" && String(p.RiotPositionNo || "").trim() === no &&
        p.Status !== "INACTIVE" && String(p.PersonnelID) !== String(payload.PersonnelID || "")
      );
      if (holder) {
        return `ตำแหน่ง ${no} ถูกครองโดย ${holder.Rank || ""} ${holder.FirstName || ""} ${holder.LastName || ""} แล้ว`.replace(/\s+/g, " ");
      }
      payload.RiotPositionNo = no;
    } else {
      payload.RiotPositionNo = "";
    }
  }
  if (payload.CallSignID !== undefined) {
    const cs = String(payload.CallSignID || "").trim();
    if (cs) {
      if (!readSheetObjects_("CallSigns").find(c => String(c.CallSignID) === cs)) return "ไม่พบนามเรียกขานที่เลือก";
      const holder = readSheetObjects_("Personnel").find(p =>
        String(p.CallSignID || "") === cs && p.Status !== "INACTIVE" && String(p.PersonnelID) !== String(payload.PersonnelID || "")
      );
      if (holder) return `นามเรียกขานนี้ถูกใช้โดย ${holder.Rank || ""} ${holder.FirstName || ""} ${holder.LastName || ""} แล้ว`.replace(/\s+/g, " ");
    }
    payload.CallSignID = cs;
  }
  if (payload.SpecialRoles !== undefined) {
    const list = Array.isArray(payload.SpecialRoles) ? payload.SpecialRoles : [];
    const clean = [];
    list.forEach(r => {
      const type = String((r && r.type) || "");
      if (SPECIAL_ROLE_TYPES_.indexOf(type) === -1) return;
      if (clean.some(c => c.type === type)) return;
      clean.push({ type: type, detail: String((r && r.detail) || "").trim() });
    });
    payload.SpecialRolesJSON = JSON.stringify(clean);
    delete payload.SpecialRoles;
  }
  return "";
}

function listPersonnel(token) {
  const user = requireAuth_(token, READ_ROLES_);
  const rows = buildPersonnelRows_(readSheetObjects_("Personnel"), readSheetObjects_("PersonalInfo"));
  return { success: true, data: personnelForUser_(user, rows) };
}

// เลขบัตรประชาชน: เพิ่ม/แก้ไขได้เฉพาะผู้มีสิทธิ์จัดการ 
function savePersonnel(token, payload) {
  const user = requireAuth_(token, ROLE_LIST_);
  const isOfficer = user.role === ROLE_OFFICER;
  if (isOfficer) {
    // เจ้าหน้าที่แก้ไขได้เฉพาะข้อมูลส่วนตัวของตนเอง และเฉพาะฟิลด์ที่กำหนด
    if (!payload || !payload.PersonnelID || String(payload.PersonnelID) !== String(user.personnelId)) {
      return { success: false, message: "เจ้าหน้าที่แก้ไขได้เฉพาะข้อมูลของตนเองเท่านั้น" };
    }
    const picked = { PersonnelID: String(payload.PersonnelID) };
    OFFICER_EDITABLE_FIELDS_.forEach(k => { if (payload[k] !== undefined) picked[k] = payload[k]; });
    payload = picked;
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const now = nowStr_();
    if (!isOfficer && (!payload.FirstName || !payload.LastName)) {
      return { success: false, message: "กรุณากรอกชื่อและนามสกุล" };
    }

    // เลขตำแหน่งเลือกได้ครั้งเดียว: ถ้ามีผู้ปฏิบัติงานครองอยู่แล้วจะบันทึกซ้ำไม่ได้
    const positionNo = String(payload.PositionNo || "").trim();
    if (positionNo) {
      const holder = readSheetObjects_("Personnel").find(p =>
        String(p.PositionNo || "").trim() === positionNo &&
        p.Status !== "INACTIVE" &&
        String(p.PersonnelID) !== String(payload.PersonnelID || "")
      );
      if (holder) {
        return { success: false, message: `เลขตำแหน่ง ${positionNo} ถูกครองโดย ${holder.Rank || ""} ${holder.FirstName || ""} ${holder.LastName || ""} แล้ว` };
      }
    }

    ensureSheetHeaders_("Personnel");
    const fieldError = validatePersonnelRound1_(payload);
    if (fieldError) return { success: false, message: fieldError };

    const normalizedPayload = Object.assign({}, payload);
    normalizedPayload.Phone = normalizePhone_(payload.Phone);
    normalizedPayload.SportsColor = String(payload.SportsColor || "");
    normalizedPayload.ShirtT = String(payload.ShirtT || "");
    normalizedPayload.ShirtJacket = String(payload.ShirtJacket || "");
    normalizedPayload.ShirtPolo = String(payload.ShirtPolo || "");
    if (Object.prototype.hasOwnProperty.call(payload, "CitizenID")) {
      normalizedPayload.CitizenID = String(payload.CitizenID || "").replace(/\s|-/g, "");
    }

    const trainingCheck = sanitizeProfileTrainings_(payload.ProfileTrainings);
    if (trainingCheck.error) return { success: false, message: trainingCheck.error };
    normalizedPayload.ProfileTrainingsJSON = JSON.stringify(trainingCheck.items);

    let targetPersonnelId = payload.PersonnelID;
    const label = [payload.Rank, payload.FirstName, payload.LastName].map(x => String(x || "").trim()).filter(Boolean).join(" ");

    if (payload.PersonnelID) {
      const updates = Object.assign({}, normalizedPayload, { UpdatedAt: now });
      delete updates.PersonnelID;
      delete updates.CreatedAt;
      delete updates.ProfileTrainings;
      PERSONAL_KEYS_.forEach(k => delete updates[k]);
      const ok = updateSheetObjectById_("Personnel", "PersonnelID", payload.PersonnelID, updates);
      if (!ok) return { success: false, message: "ไม่พบข้อมูลกำลังพลที่ต้องการแก้ไข" };
      upsertPersonalInfo_(payload.PersonnelID, normalizedPayload, now);
      writeAuditLog_(user, "UPDATE_PERSONNEL", String(payload.PersonnelID), label || String(payload.PersonnelID));
    } else {
      const newId = generateId_("POL");
      targetPersonnelId = newId;
      const newRow = Object.assign({
        PersonnelID: newId,
        LeaveQuotaSick: 30,
        LeaveQuotaVacation: 10,
        LeaveQuotaPersonal: 10,
        Status: "ACTIVE",
        CreatedAt: now,
        UpdatedAt: now
      }, normalizedPayload);
      delete newRow.ProfileTrainings;
      PERSONAL_KEYS_.forEach(k => delete newRow[k]);
      upsertPersonalInfo_(newId, normalizedPayload, now);
      newRow.PersonnelID = newId;
      appendSheetObject_("Personnel", newRow);
      setPermissionRow_(newId, ROLE_OFFICER, user.username);
      writeAuditLog_(user, "CREATE_PERSONNEL", newId, label);
    }

    return {
      success: true,
      message: payload.PersonnelID ? "แก้ไขข้อมูลกำลังพลเรียบร้อยแล้ว" : "เพิ่มข้อมูลกำลังพลเรียบร้อยแล้ว",
      id: targetPersonnelId
    };
  } finally {
    lock.releaseLock();
  }
}

function deletePersonnel(token, personnelId) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const pid = String(personnelId);
    ensureSheetHeaders_("PersonalInfo");
    deleteSheetRowById_("PersonalInfo", "PersonnelID", pid);
    const ok = deleteSheetRowById_("Personnel", "PersonnelID", pid);
    if (!ok) return { success: false, message: "ไม่พบข้อมูลที่ต้องการลบ" };
    deleteSheetRowsWhere_("Permissions", "PersonnelID", pid);
    writeAuditLog_(user, "DELETE_PERSONNEL", pid, "ลบข้อมูลกำลังพล");
    return { success: true, message: "ลบข้อมูลกำลังพลเรียบร้อยแล้ว" };
  } finally {
    lock.releaseLock();
  }
}


// ==================== PERSONNEL BATCH IMPORT ====================
function importPersonnelBatch(token, rows) {
  const user = requireAuth_(token, MANAGER_ROLES_);
  if (!Array.isArray(rows) || rows.length === 0) {
    return { success: false, message: "ไม่พบรายการข้อมูลสำหรับนำเข้า" };
  }
  if (rows.length > 500) {
    return { success: false, message: "จำกัดการนำเข้าสูงสุดครั้งละ 500 รายการ" };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const existing = readSheetObjects_("Personnel");
    const existingBadges = new Set(
      existing.map(p => String(p.BadgeNumber || "").trim().toLowerCase()).filter(Boolean)
    );
    const existingNames = new Set(
      existing.map(p => `${String(p.Rank || "").trim()}|${String(p.FirstName || "").trim()}|${String(p.LastName || "").trim()}`.toLowerCase())
    );

    const sheet = ensureSheetHeaders_("Personnel");
    const headers = getSheetHeaders_(sheet);
    const now = nowStr_();

    const toInsert = [];
    const personalToInsert = [];
    const permTargets = [];
    let skipped = 0;

    rows.forEach(item => {
      const badge = String(item.BadgeNumber || "").trim();
      const rank = String(item.Rank || "").trim();
      const firstName = String(item.FirstName || "").trim();
      const lastName = String(item.LastName || "").trim();

      if (!firstName || !lastName) {
        skipped++;
        return;
      }

      const nameKey = `${rank}|${firstName}|${lastName}`.toLowerCase();
      const isDupBadge = badge && existingBadges.has(badge.toLowerCase());
      const isDupName = existingNames.has(nameKey);
      if (isDupBadge || isDupName) {
        skipped++;
        return;
      }

      const newId = generateId_("POL");
      const record = Object.assign({
        PersonnelID: newId,
        BadgeNumber: badge,
        Rank: rank || "ส.ต.ต.",
        FirstName: firstName,
        LastName: lastName,
        Gender: item.Gender || "",
        BirthDate: item.BirthDate || "",
        CitizenID: item.CitizenID || "",
        Position: item.Position || "",
        Department: item.Department || "อำนวยการ",
        Phone: normalizePhone_(item.Phone),
        Email: item.Email || "",
        Address: item.Address || "",
        StartDate: item.StartDate || "",
        Education: item.Education || "",
        BloodType: item.BloodType || "",
        EmergencyContact: item.EmergencyContact || "",
        EmergencyPhone: normalizePhone_(item.EmergencyPhone),
        PhotoFileID: "",
        SportsColor: item.SportsColor || "",
        ShirtT: item.ShirtT || "",
        ShirtJacket: item.ShirtJacket || "",
        ShirtPolo: item.ShirtPolo || "",
        ProfileTrainingsJSON: item.ProfileTrainingsJSON || "[]",
        LeaveQuotaSick: Number(item.LeaveQuotaSick) || 30,
        LeaveQuotaVacation: Number(item.LeaveQuotaVacation) || 10,
        LeaveQuotaPersonal: Number(item.LeaveQuotaPersonal) || 10,
        Status: (String(item.Status || "ACTIVE").toUpperCase() === "INACTIVE") ? "INACTIVE" : "ACTIVE",
        Notes: item.Notes || "นำเข้าจาก CSV",
        CreatedAt: now,
        UpdatedAt: now
      }, item);

      record.PersonnelID = newId;
      record.Phone = normalizePhone_(record.Phone);
      record.Status = (String(record.Status || "ACTIVE").toUpperCase() === "INACTIVE") ? "INACTIVE" : "ACTIVE";
      personalToInsert.push({ PersonnelID: newId, BirthDate: record.BirthDate || "", SportsColor: record.SportsColor || "", ShirtT: record.ShirtT || "", ShirtJacket: record.ShirtJacket || "", ShirtPolo: record.ShirtPolo || "", UpdatedAt: now });
      PERSONAL_KEYS_.forEach(k => { record[k] = ""; });
      permTargets.push(newId);
      toInsert.push(headers.map(h => sanitizeCell_(record[h] !== undefined ? record[h] : "")));

      if (badge) existingBadges.add(badge.toLowerCase());
      existingNames.add(nameKey);
    });

    if (toInsert.length > 0) {
      const startRow = sheet.getLastRow() + 1;
      sheet.getRange(startRow, 1, toInsert.length, headers.length).setValues(toInsert);
    }

    if (personalToInsert.length > 0) {
      const pSheet = ensureSheetHeaders_("PersonalInfo");
      const pHeaders = getSheetHeaders_(pSheet);
      const pRows = personalToInsert.map(r => pHeaders.map(h => sanitizeCell_(r[h] !== undefined ? r[h] : "")));
      pSheet.getRange(pSheet.getLastRow() + 1, 1, pRows.length, pHeaders.length).setValues(pRows);
    }

    writeBulkRoles_(permTargets, now);

    writeAuditLog_(
      user,
      "IMPORT_PERSONNEL_CSV",
      "Personnel",
      `นำเข้าสำเร็จ ${toInsert.length} รายการ ข้าม/ซ้ำ ${skipped} รายการ`
    );

    return {
      success: true,
      imported: toInsert.length,
      skipped: skipped,
      message: `นำเข้าข้อมูลสำเร็จ ${formatNumber_(toInsert.length)} รายการ (ข้ามข้อมูลซ้ำ/ไม่สมบูรณ์ ${formatNumber_(skipped)} รายการ)`
    };
  } finally {
    lock.releaseLock();
  }
}

// ==================== ตรวจการลากับการอบรมที่ซ้อนกัน ====================
// การลาและการอบรมของกำลังพลคนเดียวกันห้ามมีช่วงวันที่ซ้อนกัน
function dateKey_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TIMEZONE, "yyyy-MM-dd");
  return String(v || "").slice(0, 10);
}

function findScheduleConflict_(personnelIds, startDate, endDate, opts) {
  const o = opts || {};
  const s = dateKey_(startDate);
  const e = dateKey_(endDate || startDate);
  const ignoreLeaveId = String(o.leaveId || "");
  const ignoreTrainingIds = (o.trainingIds || []).map(String);
  const overlaps = r => dateKey_(r.StartDate) <= e && dateKey_(r.EndDate || r.StartDate) >= s;
  const leaves = o.checkLeaves ? readSheetObjects_("Leaves") : [];
  const trainings = o.checkTrainings ? readSheetObjects_("Trainings") : [];
  const people = readSheetObjects_("Personnel");
  for (const pid of personnelIds.map(String)) {
    const p = people.find(x => String(x.PersonnelID) === pid);
    const name = p ? `${p.Rank} ${p.FirstName} ${p.LastName}` : pid;
    if (o.checkLeaves) {
      const lv = leaves.find(l => String(l.PersonnelID) === pid && String(l.LeaveID) !== ignoreLeaveId && overlaps(l));
      if (lv) return `${name} มีการลาในช่วงวันที่ซ้อนกัน จึงบันทึกการอบรมในช่วงนี้ไม่ได้ (การลาและการอบรมห้ามซ้อนกัน)`;
    }
    if (o.checkTrainings) {
      const tr = trainings.find(t => String(t.PersonnelID) === pid && ignoreTrainingIds.indexOf(String(t.TrainingID)) === -1 && overlaps(t));
      if (tr) return `${name} มีการอบรมในช่วงวันที่ซ้อนกัน จึงบันทึกการลาในช่วงนี้ไม่ได้ (การลาและการอบรมห้ามซ้อนกัน)`;
    }
  }
  return "";
}

// ==================== LEAVE MANAGEMENT ====================
function listLeaves(token) {
  requireAuth_(token, MANAGER_ROLES_);
  return { success: true, data: readSheetObjects_("Leaves") };
}

function saveLeave(token, payload) {
  const user = requireAuth_(token, MANAGER_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (!payload.PersonnelID || !payload.LeaveType || !payload.StartDate || !payload.EndDate) {
      return { success: false, message: "กรุณากรอกข้อมูลการลาให้ครบถ้วน" };
    }

    const personnel = readSheetObjects_("Personnel").find(p => String(p.PersonnelID) === String(payload.PersonnelID));
    const fullName = personnel ? `${personnel.FirstName} ${personnel.LastName}` : (payload.FullName || "");
    const rank = personnel ? personnel.Rank : (payload.Rank || "");
    const dept = personnel ? personnel.Department : (payload.Department || "");

    const conflict = findScheduleConflict_([payload.PersonnelID], payload.StartDate, payload.EndDate, {
      checkTrainings: true,
      leaveId: payload.LeaveID
    });
    if (conflict) return { success: false, message: conflict };

    const start = new Date(payload.StartDate);
    const end = new Date(payload.EndDate);
    const diffDays = Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1);
    const now = nowStr_();

    if (payload.LeaveID) {
      const ok = updateSheetObjectById_("Leaves", "LeaveID", payload.LeaveID, {
        PersonnelID: payload.PersonnelID,
        FullName: fullName,
        Rank: rank,
        Department: dept,
        LeaveType: payload.LeaveType,
        StartDate: payload.StartDate,
        EndDate: payload.EndDate,
        TotalDays: diffDays,
        Reason: payload.Reason || "",
        ContactDuringLeave: payload.ContactDuringLeave || "",
        UpdatedAt: now
      });
      if (!ok) return { success: false, message: "ไม่พบรายการลา" };
      writeAuditLog_(user, "UPDATE_LEAVE", payload.LeaveID, `${fullName} (${payload.LeaveType})`);
      return { success: true, message: "แก้ไขใบลาเรียบร้อยแล้ว" };
    } else {
      const newId = generateId_("LV");
      appendSheetObject_("Leaves", {
        LeaveID: newId,
        PersonnelID: payload.PersonnelID,
        FullName: fullName,
        Rank: rank,
        Department: dept,
        LeaveType: payload.LeaveType,
        StartDate: payload.StartDate,
        EndDate: payload.EndDate,
        TotalDays: diffDays,
        Reason: payload.Reason || "",
        ContactDuringLeave: payload.ContactDuringLeave || "",
        AttachmentFileID: payload.AttachmentFileID || "",
        ApprovalStatus: "RECORDED",
        ApproverName: "",
        ApprovalDate: "",
        ApprovalNotes: "",
        CreatedBy: user.fullName,
        CreatedAt: now,
        UpdatedAt: now
      });
      writeAuditLog_(user, "CREATE_LEAVE", newId, `${fullName} (${payload.LeaveType} ${diffDays} วัน)`);
      return { success: true, message: "บันทึกคำขอลาเรียบร้อยแล้ว", id: newId };
    }
  } finally {
    lock.releaseLock();
  }
}

function deleteLeave(token, leaveId) {
  const user = requireAuth_(token, MANAGER_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ok = deleteSheetRowById_("Leaves", "LeaveID", leaveId);
    if (!ok) return { success: false, message: "ไม่พบรายการลา" };
    writeAuditLog_(user, "DELETE_LEAVE", leaveId, "ลบรายการลา");
    return { success: true, message: "ลบรายการลาเรียบร้อยแล้ว" };
  } finally {
    lock.releaseLock();
  }
}

// ==================== TRAINING MANAGEMENT ====================
function listTrainings(token) {
  requireAuth_(token, MANAGER_ROLES_);
  return { success: true, data: readSheetObjects_("Trainings") };
}

function saveTraining(token, payload) {
  const user = requireAuth_(token, MANAGER_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const personnelIds = Array.isArray(payload.PersonnelIDs)
      ? Array.from(new Set(payload.PersonnelIDs.map(x => String(x || "").trim()).filter(Boolean)))
      : (payload.PersonnelID ? [String(payload.PersonnelID).trim()] : []);

    if (personnelIds.length === 0 || !payload.CourseName || !payload.StartDate) {
      return { success: false, message: "กรุณากรอกข้อมูลการอบรมและเลือกกำลังพลให้ครบถ้วน" };
    }

    const trainingConflict = findScheduleConflict_(personnelIds, payload.StartDate, payload.EndDate || payload.StartDate, { checkLeaves: true });
    if (trainingConflict) return { success: false, message: trainingConflict };

    const allPersonnel = readSheetObjects_("Personnel");
    const now = nowStr_();
    let createdCount = 0;

    if (payload.TrainingID) {
      const pid = personnelIds[0];
      const p = allPersonnel.find(item => String(item.PersonnelID) === pid);
      const fullName = p ? `${p.FirstName} ${p.LastName}` : (payload.FullName || "");
      const rank = p ? p.Rank : (payload.Rank || "");
      const dept = p ? p.Department : (payload.Department || "");
      const ok = updateSheetObjectById_("Trainings", "TrainingID", payload.TrainingID, {
        PersonnelID: pid,
        FullName: fullName,
        Rank: rank,
        Department: dept,
        CourseName: payload.CourseName,
        Category: payload.Category || "ทั่วไป",
        Organizer: payload.Organizer || "",
        Location: payload.Location || "",
        StartDate: payload.StartDate,
        EndDate: payload.EndDate || payload.StartDate,
        Notes: payload.Notes || "",
        UpdatedAt: now
      });
      if (!ok) return { success: false, message: "ไม่พบประวัติการอบรม" };
      writeAuditLog_(user, "UPDATE_TRAINING", payload.TrainingID, payload.CourseName);
      return { success: true, message: "แก้ไขประวัติการอบรมเรียบร้อยแล้ว" };
    } else {
      personnelIds.forEach(pid => {
        const p = allPersonnel.find(item => String(item.PersonnelID) === pid);
        const fullName = p ? `${p.FirstName} ${p.LastName}` : (payload.FullName || "");
        const rank = p ? p.Rank : (payload.Rank || "");
        const dept = p ? p.Department : (payload.Department || "");
        const newId = generateId_("TRN");

        appendSheetObject_("Trainings", {
          TrainingID: newId,
          PersonnelID: pid,
          FullName: fullName,
          Rank: rank,
          Department: dept,
          CourseName: payload.CourseName,
          Category: payload.Category || "ทั่วไป",
          Organizer: payload.Organizer || "",
          Location: payload.Location || "",
          StartDate: payload.StartDate,
          EndDate: payload.EndDate || payload.StartDate,
          TotalHours: 0,
          CertificateNo: "",
          Result: "",
          AttachmentFileID: payload.AttachmentFileID || "",
          Notes: payload.Notes || "",
          CreatedBy: user.fullName,
          CreatedAt: now,
          UpdatedAt: now
        });
        createdCount++;
      });
      writeAuditLog_(user, "CREATE_TRAINING", payload.CourseName, `บันทึกการอบรมให้กำลังพล ${createdCount} นาย`);
      return { success: true, message: `บันทึกประวัติการอบรมเรียบร้อยแล้ว (${formatNumber_(createdCount)} นาย)` };
    }
  } finally {
    lock.releaseLock();
  }
}

function deleteTraining(token, trainingId) {
  const user = requireAuth_(token, MANAGER_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ok = deleteSheetRowById_("Trainings", "TrainingID", trainingId);
    if (!ok) return { success: false, message: "ไม่พบประวัติการอบรม" };
    writeAuditLog_(user, "DELETE_TRAINING", trainingId, "ลบประวัติการอบรม");
    return { success: true, message: "ลบประวัติการอบรมเรียบร้อยแล้ว" };
  } finally {
    lock.releaseLock();
  }
}

// ==================== PERSONAL INFO (ตาราง PersonalInfo) ====================
function upsertPersonalInfo_(personnelId, payload, now) {
  ensureSheetHeaders_("PersonalInfo");
  const fields = {
    BirthDate: String(payload.BirthDate || ""),
    SportsColor: String(payload.SportsColor || ""),
    ShirtT: String(payload.ShirtT || ""),
    ShirtJacket: String(payload.ShirtJacket || ""),
    ShirtPolo: String(payload.ShirtPolo || ""),
    ShirtNumber: String(payload.ShirtNumber || ""),
    ShirtBackText: String(payload.ShirtBackText || ""),
    UpdatedAt: now
  };
  const ok = updateSheetObjectById_("PersonalInfo", "PersonnelID", String(personnelId), fields);
  if (!ok) appendSheetObject_("PersonalInfo", Object.assign({ PersonnelID: String(personnelId) }, fields));
}

// ==================== TRAINING COURSE (แก้ไข/ลบทั้งหลักสูตร) ====================
function saveTrainingCourse(token, payload) {
  const user = requireAuth_(token, MANAGER_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const personnelIds = Array.from(new Set(
      (Array.isArray(payload.PersonnelIDs) ? payload.PersonnelIDs : []).map(x => String(x || "").trim()).filter(Boolean)
    ));
    if (personnelIds.length === 0 || !payload.CourseName || !payload.StartDate) {
      return { success: false, message: "กรุณากรอกข้อมูลการอบรมและเลือกกำลังพลให้ครบถ้วน" };
    }
    const courseConflict = findScheduleConflict_(personnelIds, payload.StartDate, payload.EndDate || payload.StartDate, { checkLeaves: true });
    if (courseConflict) return { success: false, message: courseConflict };
    const existingIds = (Array.isArray(payload.TrainingIDs) ? payload.TrainingIDs : []).map(x => String(x));
    const allPersonnel = readSheetObjects_("Personnel");
    const existing = readSheetObjects_("Trainings").filter(t => existingIds.indexOf(String(t.TrainingID)) !== -1);
    const now = nowStr_();

    const courseFields = pid => {
      const p = allPersonnel.find(item => String(item.PersonnelID) === pid);
      return {
        PersonnelID: pid,
        FullName: p ? `${p.FirstName} ${p.LastName}` : "",
        Rank: p ? p.Rank : "",
        Department: p ? p.Department : "",
        CourseName: payload.CourseName,
        Category: payload.Category || "ทั่วไป",
        Organizer: payload.Organizer || "",
        Location: payload.Location || "",
        StartDate: payload.StartDate,
        EndDate: payload.EndDate || payload.StartDate,
        Notes: payload.Notes || "",
        UpdatedAt: now
      };
    };

    // ผู้เข้าร่วมที่ยังอยู่ในรายการ: อัปเดตข้อมูล / ผู้เข้าร่วมที่ถูกเอาออก: ลบแถว
    const kept = {};
    existing.forEach(t => {
      const pid = String(t.PersonnelID);
      if (personnelIds.indexOf(pid) !== -1 && !kept[pid]) {
        kept[pid] = true;
        updateSheetObjectById_("Trainings", "TrainingID", String(t.TrainingID), courseFields(pid));
      } else {
        deleteSheetRowById_("Trainings", "TrainingID", String(t.TrainingID));
      }
    });

    // ผู้เข้าร่วมที่เพิ่มใหม่: สร้างแถวใหม่
    personnelIds.forEach(pid => {
      if (kept[pid]) return;
      appendSheetObject_("Trainings", Object.assign({
        TrainingID: generateId_("TRN"),
        TotalHours: 0,
        CertificateNo: "",
        Result: "",
        AttachmentFileID: "",
        CreatedBy: user.fullName,
        CreatedAt: now
      }, courseFields(pid)));
    });

    writeAuditLog_(user, "UPDATE_TRAINING_COURSE", payload.CourseName, `ผู้เข้าร่วม ${personnelIds.length} นาย`);
    return { success: true, message: "บันทึกการแก้ไขหลักสูตรเรียบร้อยแล้ว" };
  } finally {
    lock.releaseLock();
  }
}

function deleteTrainingCourse(token, trainingIds) {
  const user = requireAuth_(token, MANAGER_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ids = (Array.isArray(trainingIds) ? trainingIds : []).map(x => String(x));
    let removed = 0;
    ids.forEach(id => { if (deleteSheetRowById_("Trainings", "TrainingID", id)) removed++; });
    if (removed === 0) return { success: false, message: "ไม่พบประวัติการอบรมที่ต้องการลบ" };
    writeAuditLog_(user, "DELETE_TRAINING_COURSE", ids[0] || "", `ลบประวัติการอบรม ${removed} รายการ`);
    return { success: true, message: `ลบหลักสูตรเรียบร้อยแล้ว (${formatNumber_(removed)} รายการ)` };
  } finally {
    lock.releaseLock();
  }
}

// ==================== POSITION NUMBER (เลขตำแหน่ง) ====================
function listPositions(token) {
  requireAuth_(token, READ_ROLES_);
  return { success: true, data: readSheetObjects_("Positions") };
}

function savePosition(token, payload) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const no = String(payload.PositionNo || "").trim();
    const pos = String(payload.Position || "").trim();
    const dept = String(payload.Department || "").trim();
    if (!no || !pos || !dept) {
      return { success: false, message: "กรุณากรอกเลขตำแหน่ง ตำแหน่ง และสายงานให้ครบถ้วน" };
    }
    const selfId = String(payload.PositionID || "");
    const dup = readSheetObjects_("Positions").find(x =>
      String(x.PositionNo).trim().toLowerCase() === no.toLowerCase() && String(x.PositionID) !== selfId
    );
    if (dup) return { success: false, message: "เลขตำแหน่งนี้มีอยู่ในระบบแล้ว" };

    const now = nowStr_();
    const fields = { PositionNo: no, Position: pos, Department: dept, Notes: String(payload.Notes || ""), UpdatedAt: now };
    if (selfId) {
      const ok = updateSheetObjectById_("Positions", "PositionID", selfId, fields);
      if (!ok) return { success: false, message: "ไม่พบข้อมูลเลขตำแหน่งที่ต้องการแก้ไข" };
      writeAuditLog_(user, "UPDATE_POSITION", no, `${pos} (${dept})`);
      return { success: true, message: "แก้ไขเลขตำแหน่งเรียบร้อยแล้ว" };
    }
    const newId = generateId_("PSN");
    appendSheetObject_("Positions", Object.assign({ PositionID: newId, CreatedAt: now }, fields));
    writeAuditLog_(user, "CREATE_POSITION", no, `${pos} (${dept})`);
    return { success: true, message: "เพิ่มเลขตำแหน่งเรียบร้อยแล้ว", id: newId };
  } finally {
    lock.releaseLock();
  }
}

function deletePosition(token, positionId) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ok = deleteSheetRowById_("Positions", "PositionID", positionId);
    if (!ok) return { success: false, message: "ไม่พบข้อมูลเลขตำแหน่งที่ต้องการลบ" };
    writeAuditLog_(user, "DELETE_POSITION", positionId, "ลบเลขตำแหน่ง");
    return { success: true, message: "ลบเลขตำแหน่งเรียบร้อยแล้ว" };
  } finally {
    lock.releaseLock();
  }
}

// ==================== STATIONS / PATROL UNITS (แผนที่สถานที่) ====================
// Stations เก็บข้อมูลสถานที่ และ StationMembers เก็บรายชื่อกำลังพลที่สังกัดแต่ละสถานที่

// ลบทุกแถวในชีตที่คอลัมน์ idCol ตรงกับ idVal (คืนจำนวนแถวที่ลบ)
function deleteSheetRowsWhere_(sheetName, idCol, idVal) {
  const sheet = getSpreadsheet_().getSheetByName(sheetName);
  if (!sheet) return 0;
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return 0;
  const idIdx = data[0].indexOf(idCol);
  if (idIdx === -1) return 0;
  let removed = 0;
  for (let i = data.length - 1; i >= 1; i--) {
    if (String(data[i][idIdx]) === String(idVal)) {
      sheet.deleteRow(i + 1);
      removed++;
    }
  }
  return removed;
}

// ==================== RIOT POSITIONS & CALL SIGNS (ชีตใหม่ รอบที่ 2) ====================
// เฉพาะแอดมินเพิ่ม แก้ไข และลบ ส่วนอำนวยการดูได้ผ่าน getAppData
function saveRiotPosition(token, payload) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const no = String(payload.RiotPositionNo || "").trim();
    const pos = String(payload.Position || "").trim();
    if (!no || !pos) return { success: false, message: "กรุณากรอกเลขตำแหน่งและตำแหน่งให้ครบถ้วน" };
    const selfId = String(payload.RiotPositionID || "");
    const rows = readSheetObjects_("RiotPositions");
    if (rows.some(x => String(x.RiotPositionNo).trim().toLowerCase() === no.toLowerCase() && String(x.RiotPositionID) !== selfId)) {
      return { success: false, message: "เลขตำแหน่งกองร้อยนี้มีอยู่ในระบบแล้ว" };
    }
    const now = nowStr_();
    const fields = { RiotPositionNo: no, Position: pos, Notes: String(payload.Notes || ""), UpdatedAt: now };
    if (selfId) {
      const old = rows.find(x => String(x.RiotPositionID) === selfId);
      if (!old) return { success: false, message: "ไม่พบข้อมูลที่ต้องการแก้ไข" };
      const oldNo = String(old.RiotPositionNo || "").trim();
      updateSheetObjectById_("RiotPositions", "RiotPositionID", selfId, fields);
      if (oldNo !== no) {
        // เปลี่ยนเลขตำแหน่ง ให้ตามเลขใหม่กับกำลังพลที่ครองตำแหน่งนี้อยู่
        readSheetObjects_("Personnel").forEach(p => {
          if (p.RiotCompany === "YES" && String(p.RiotPositionNo || "").trim() === oldNo) {
            updateSheetObjectById_("Personnel", "PersonnelID", String(p.PersonnelID), { RiotPositionNo: no, UpdatedAt: now });
          }
        });
      }
      writeAuditLog_(user, "UPDATE_RIOT_POSITION", no, pos);
      return { success: true, message: "แก้ไขตำแหน่งกองร้อยเรียบร้อยแล้ว" };
    }
    const newId = generateId_("RCP");
    appendSheetObject_("RiotPositions", Object.assign({ RiotPositionID: newId, CreatedAt: now }, fields));
    writeAuditLog_(user, "CREATE_RIOT_POSITION", no, pos);
    return { success: true, message: "เพิ่มตำแหน่งกองร้อยเรียบร้อยแล้ว", id: newId };
  } finally {
    lock.releaseLock();
  }
}

function deleteRiotPosition(token, id) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const row = readSheetObjects_("RiotPositions").find(x => String(x.RiotPositionID) === String(id));
    if (!row) return { success: false, message: "ไม่พบตำแหน่งกองร้อยที่ต้องการลบ" };
    const no = String(row.RiotPositionNo || "").trim();
    const holder = readSheetObjects_("Personnel").find(p =>
      p.RiotCompany === "YES" && String(p.RiotPositionNo || "").trim() === no && p.Status !== "INACTIVE"
    );
    if (holder) return { success: false, message: "ลบไม่ได้ เพราะตำแหน่งนี้มีผู้ครองอยู่ กรุณาเอาออกจากตำแหน่งก่อน" };
    deleteSheetRowById_("RiotPositions", "RiotPositionID", String(id));
    writeAuditLog_(user, "DELETE_RIOT_POSITION", no, String(row.Position || ""));
    return { success: true, message: "ลบตำแหน่งกองร้อยเรียบร้อยแล้ว" };
  } finally {
    lock.releaseLock();
  }
}

function saveCallSign(token, payload) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const name = String(payload.CallSign || "").trim();
    if (!name) return { success: false, message: "กรุณากรอกนามเรียกขาน" };
    const selfId = String(payload.CallSignID || "");
    const rows = readSheetObjects_("CallSigns");
    if (rows.some(x => String(x.CallSign).trim().toLowerCase() === name.toLowerCase() && String(x.CallSignID) !== selfId)) {
      return { success: false, message: "นามเรียกขานนี้มีอยู่ในระบบแล้ว" };
    }
    const now = nowStr_();
    const fields = { CallSign: name, Notes: String(payload.Notes || ""), UpdatedAt: now };
    if (selfId) {
      if (!updateSheetObjectById_("CallSigns", "CallSignID", selfId, fields)) {
        return { success: false, message: "ไม่พบข้อมูลที่ต้องการแก้ไข" };
      }
      writeAuditLog_(user, "UPDATE_CALLSIGN", name, "");
      return { success: true, message: "แก้ไขนามเรียกขานเรียบร้อยแล้ว" };
    }
    const newId = generateId_("CSN");
    appendSheetObject_("CallSigns", Object.assign({ CallSignID: newId, CreatedAt: now }, fields));
    writeAuditLog_(user, "CREATE_CALLSIGN", name, "");
    return { success: true, message: "เพิ่มนามเรียกขานเรียบร้อยแล้ว", id: newId };
  } finally {
    lock.releaseLock();
  }
}

function deleteCallSign(token, id) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const row = readSheetObjects_("CallSigns").find(x => String(x.CallSignID) === String(id));
    if (!row) return { success: false, message: "ไม่พบนามเรียกขานที่ต้องการลบ" };
    const holder = readSheetObjects_("Personnel").find(p =>
      String(p.CallSignID || "") === String(id) && p.Status !== "INACTIVE"
    );
    if (holder) return { success: false, message: "ลบไม่ได้ เพราะนามเรียกขานนี้ถูกใช้อยู่ กรุณาเปลี่ยนนามเรียกขานของกำลังพลก่อน" };
    deleteSheetRowById_("CallSigns", "CallSignID", String(id));
    writeAuditLog_(user, "DELETE_CALLSIGN", String(row.CallSign || ""), "");
    return { success: true, message: "ลบนามเรียกขานเรียบร้อยแล้ว" };
  } finally {
    lock.releaseLock();
  }
}

// ==================== SALARY SCALES (ตารางอัตราเงินเดือนมาตรฐาน) ====================
// ตรวจแถวเดียวของตารางเงินเดือน: อัตรา ขั้น (0.5 ขั้น) จำนวนเงิน (ไม่เกิน 5 หลัก)
function validateSalaryRow_(level, step, amount) {
  const lv = String(level || "").trim();
  if (SALARY_LEVELS_.indexOf(lv) === -1) return { error: "อัตราเงินเดือนไม่ถูกต้อง" };
  const st = Number(step);
  if (!isFinite(st) || st <= 0 || (st * 2) % 1 !== 0) return { error: "ขั้นต้องเป็นทีละ 0.5 เช่น 1.0 หรือ 1.5" };
  const amt = Number(amount);
  if (!isFinite(amt) || amt <= 0 || amt > 99999) return { error: "จำนวนเงินต้องเป็นตัวเลขไม่เกิน 5 หลัก" };
  return { level: lv, step: st, amount: Math.round(amt) };
}

function saveSalaryScale(token, payload) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const v = validateSalaryRow_(payload.Level, payload.Step, payload.Amount);
    if (v.error) return { success: false, message: v.error };
    const selfId = String(payload.ScaleID || "");
    const rows = readSheetObjects_("SalaryScales");
    if (rows.some(x => String(x.Level).trim() === v.level && Number(x.Step) === v.step && String(x.ScaleID) !== selfId)) {
      return { success: false, message: "อัตรานี้มีขั้นดังกล่าวอยู่ในตารางแล้ว" };
    }
    const now = nowStr_();
    const fields = { Level: v.level, Step: v.step, Amount: v.amount, UpdatedAt: now };
    if (selfId) {
      if (!updateSheetObjectById_("SalaryScales", "ScaleID", selfId, fields)) {
        return { success: false, message: "ไม่พบข้อมูลที่ต้องการแก้ไข" };
      }
      writeAuditLog_(user, "UPDATE_SALARY_SCALE", v.level, String(v.step));
      return { success: true, message: "แก้ไขอัตราเงินเดือนเรียบร้อยแล้ว" };
    }
    const newId = generateId_("SAL");
    appendSheetObject_("SalaryScales", Object.assign({ ScaleID: newId, CreatedAt: now }, fields));
    writeAuditLog_(user, "CREATE_SALARY_SCALE", v.level, String(v.step));
    return { success: true, message: "เพิ่มอัตราเงินเดือนเรียบร้อยแล้ว", id: newId };
  } finally {
    lock.releaseLock();
  }
}

function deleteSalaryScale(token, id) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const row = readSheetObjects_("SalaryScales").find(x => String(x.ScaleID) === String(id));
    if (!row) return { success: false, message: "ไม่พบข้อมูลที่ต้องการลบ" };
    deleteSheetRowById_("SalaryScales", "ScaleID", String(id));
    writeAuditLog_(user, "DELETE_SALARY_SCALE", String(row.Level || ""), String(row.Step || ""));
    return { success: true, message: "ลบอัตราเงินเดือนเรียบร้อยแล้ว" };
  } finally {
    lock.releaseLock();
  }
}

// นำเข้าตารางทั้งหมดจาก CSV (แทนที่ของเดิมทั้งหมด)
function importSalaryScales(token, rows) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  if (!Array.isArray(rows) || rows.length === 0) return { success: false, message: "ไม่พบข้อมูลสำหรับนำเข้า" };
  if (rows.length > 2000) return { success: false, message: "จำกัดการนำเข้าสูงสุด 2,000 รายการ" };
  const clean = [];
  const seen = {};
  for (let i = 0; i < rows.length; i++) {
    const check = validateSalaryRow_((rows[i] || {}).level, (rows[i] || {}).step, (rows[i] || {}).amount);
    if (check.error) return { success: false, message: `แถวที่ ${formatNumber_(i + 1)}: ${check.error}` };
    const key = check.level + "|" + check.step;
    if (seen[key]) return { success: false, message: `แถวที่ ${formatNumber_(i + 1)}: ซ้ำกับรายการอื่น (${check.level} ขั้น ${check.step})` };
    seen[key] = true;
    clean.push(check);
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheet = ensureSheetHeaders_("SalaryScales");
    const headers = getSheetHeaders_(sheet);
    const now = nowStr_();
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) sheet.deleteRows(2, lastRow - 1);
    const values = clean.map(c => rowFrom_(headers, {
      ScaleID: generateId_("SAL"), Level: c.level, Step: c.step, Amount: c.amount, CreatedAt: now, UpdatedAt: now
    }));
    sheet.getRange(2, 1, values.length, headers.length).setValues(values);
    writeAuditLog_(user, "IMPORT_SALARY_SCALES", "SalaryScales", `นำเข้า ${clean.length} รายการ`);
    return { success: true, message: `นำเข้าตารางอัตราเงินเดือนเรียบร้อยแล้ว (${formatNumber_(clean.length)} รายการ)` };
  } finally {
    lock.releaseLock();
  }
}

function listStations(token) {
  requireAuth_(token, MANAGER_ROLES_);
  const data = buildStations_(readSheetObjects_("Stations"), readSheetObjects_("StationMembers"), readSheetObjects_("Personnel"));
  return { success: true, data: data };
}

function saveStation(token, payload) {
  const user = requireAuth_(token, MANAGER_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const name = String(payload.StationName || "").trim();
    const unit = String(payload.PatrolUnit || "").trim();
    const lat = parseFloat(payload.Latitude);
    const lng = parseFloat(payload.Longitude);
    if (!name || !unit) {
      return { success: false, message: "กรุณากรอกชื่อสถานที่และสายตรวจ-หน่วยบริการ" };
    }
    if (isNaN(lat) || Math.abs(lat) > 90 || isNaN(lng) || Math.abs(lng) > 180) {
      return { success: false, message: "พิกัดไม่ถูกต้อง (ละติจูด -90 ถึง 90, ลองจิจูด -180 ถึง 180)" };
    }

    // รับเฉพาะกำลังพลที่มีอยู่จริง และไม่ซ้ำกัน
    const validPersonnel = {};
    readSheetObjects_("Personnel").forEach(p => { validPersonnel[String(p.PersonnelID)] = true; });
    const staffIds = [];
    (Array.isArray(payload.StaffIDs) ? payload.StaffIDs : []).forEach(id => {
      const sid = String(id || "");
      if (sid && validPersonnel[sid] && staffIds.indexOf(sid) === -1) staffIds.push(sid);
    });

    // กำลังพลหนึ่งคนสังกัดสถานที่ได้เพียงแห่งเดียว
    const editingId = String(payload.StationID || "");
    const stationNames = {};
    readSheetObjects_("Stations").forEach(s => { stationNames[String(s.StationID)] = String(s.StationName || ""); });
    const memberRows = readSheetObjects_("StationMembers");
    for (let i = 0; i < staffIds.length; i++) {
      const other = memberRows.find(m => String(m.PersonnelID) === staffIds[i] && String(m.StationID) !== editingId);
      if (other) {
        const pr = readSheetObjects_("Personnel").find(p => String(p.PersonnelID) === staffIds[i]) || {};
        return { success: false, message: `${pr.Rank || ""} ${pr.FirstName || ""} ${pr.LastName || ""} สังกัดสถานที่ "${stationNames[String(other.StationID)] || ""}" อยู่แล้ว`.replace(/\s+/g, " ") };
      }
    }

    const headId = String(payload.HeadPersonnelID || "");
    if (headId && staffIds.indexOf(headId) === -1) {
      return { success: false, message: "หัวหน้าสถานที่ต้องเป็นกำลังพลที่อยู่ในรายชื่อสังกัด" };
    }

    const now = nowStr_();
    const selfId = String(payload.StationID || "");
    const fields = {
      StationName: name,
      PatrolUnit: unit,
      Latitude: lat,
      Longitude: lng,
      LocationDetail: String(payload.LocationDetail || ""),
      HeadPersonnelID: headId,
      Notes: String(payload.Notes || ""),
      UpdatedAt: now
    };

    let stationId = selfId;
    if (selfId) {
      const ok = updateSheetObjectById_("Stations", "StationID", selfId, fields);
      if (!ok) return { success: false, message: "ไม่พบข้อมูลสถานที่ที่ต้องการแก้ไข" };
    } else {
      stationId = generateId_("STN");
      appendSheetObject_("Stations", Object.assign({ StationID: stationId, CreatedAt: now }, fields));
    }

    // อัปเดตรายชื่อกำลังพลที่สังกัด (ลบของเดิมแล้วเขียนใหม่)
    deleteSheetRowsWhere_("StationMembers", "StationID", stationId);
    staffIds.forEach(pid => {
      appendSheetObject_("StationMembers", { StationID: stationId, PersonnelID: pid, AddedAt: now });
    });

    writeAuditLog_(user, selfId ? "UPDATE_STATION" : "CREATE_STATION", name, `${unit} | กำลังพล ${staffIds.length} นาย`);
    return {
      success: true,
      message: selfId ? "แก้ไขข้อมูลสถานที่เรียบร้อยแล้ว" : "เพิ่มข้อมูลสถานที่เรียบร้อยแล้ว",
      id: stationId
    };
  } finally {
    lock.releaseLock();
  }
}

function deleteStation(token, stationId) {
  const user = requireAuth_(token, MANAGER_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const st = readSheetObjects_("Stations").find(x => String(x.StationID) === String(stationId));
    if (!st) return { success: false, message: "ไม่พบข้อมูลสถานที่ที่ต้องการลบ" };
    deleteSheetRowsWhere_("StationMembers", "StationID", stationId);
    deleteSheetRowById_("Stations", "StationID", stationId);
    writeAuditLog_(user, "DELETE_STATION", String(st.StationName || ""), "ลบสถานที่และรายชื่อกำลังพลที่สังกัด");
    return { success: true, message: "ลบข้อมูลสถานที่เรียบร้อยแล้ว" };
  } finally {
    lock.releaseLock();
  }
}

// ==================== FILE UPLOAD (GOOGLE DRIVE) ====================
function uploadAttachment(token, base64Data, fileName, mimeType, subFolderName) {
  const user = requireAuth_(token);
  const root = getDriveFolder_();
  let targetFolder = root;

  if (subFolderName) {
    const it = root.getFoldersByName(subFolderName);
    targetFolder = it.hasNext() ? it.next() : root.createFolder(subFolderName);
  }

  const bytes = Utilities.base64Decode(base64Data);
  const blob = Utilities.newBlob(bytes, mimeType || "application/octet-stream", fileName || "file");
  const file = targetFolder.createFile(blob);
  writeAuditLog_(user, "UPLOAD_FILE", file.getId(), fileName);
  return { success: true, fileId: file.getId(), fileName: file.getName() };
}

function getDriveImageDataUrl(token, fileId) {
  const user = requireAuth_(token, READ_ROLES_);
  if (!fileId) return { success: false, dataUrl: "" };
  // บุคคลทั่วไปดูได้เฉพาะโลโก้สถานี (รูปประจำตัวกำลังพลไม่เปิดให้บุคคลทั่วไป)
  if (user.role === ROLE_GUEST && String(fileId) !== String(settingsMap_()[STATION_LOGO_KEY_] || "") && String(fileId) !== STATUS_WORM_FILE_ID_) return { success: false, dataUrl: "" };
  try {
    const file = DriveApp.getFileById(String(fileId));
    const blob = file.getBlob();
    const b64 = Utilities.base64Encode(blob.getBytes());
    return { success: true, dataUrl: `data:${blob.getContentType()};base64,${b64}` };
  } catch (err) {
    return { success: false, dataUrl: "" };
  }
}

// ==================== SETTINGS & USERS ====================
// ข้อมูลสถานีที่ใช้แสดงหน้าเข้าสู่ระบบ (ไม่ต้องล็อกอิน และไม่ส่งข้อมูลละเอียดอ่อน)
function getPublicStationInfo() {
  const map = settingsMap_();
  const data = {};
  STATION_TEXT_KEYS_.forEach(k => { data[k] = String(map[k] === undefined || map[k] === null ? "" : map[k]); });

  // โลโก้: อ่านเฉพาะไฟล์ที่ตั้งไว้ใน Settings (ไม่รับรหัสไฟล์จากหน้าเว็บ)
  let logo = "";
  if (map[STATION_LOGO_KEY_]) {
    try {
      const blob = DriveApp.getFileById(String(map[STATION_LOGO_KEY_])).getBlob();
      logo = `data:${blob.getContentType()};base64,${Utilities.base64Encode(blob.getBytes())}`;
    } catch (err) {
      logo = "";
    }
  }

  const admins = Object.keys(ADMIN_ACCOUNTS_).map(u => ({ username: u, name: adminName_(u, map), photo: adminPhotoDataUrl_(map[ADMIN_PHOTO_KEY_PREFIX_ + u]) }));
  return { success: true, data: data, logo: logo, admins: admins };
}

function getSettings(token) {
  requireAuth_(token, MANAGER_ROLES_);
  const rows = readSheetObjects_("Settings");
  const map = {};
  rows.forEach(r => {
    if (String(r.Key).indexOf(ADMIN_PASS_PREFIX_) === 0) return;
    map[r.Key] = r.Value;
  });
  return { success: true, data: map };
}

function saveSettings(token, settingsMap) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  const map = settingsMap || {};
  const clean = {};
  STATION_TEXT_KEYS_.forEach(k => {
    if (map[k] !== undefined) clean[k] = String(map[k] === null ? "" : map[k]).trim();
  });
  if (clean.ZIPCODE && !/^\d{5}$/.test(clean.ZIPCODE)) {
    return { success: false, message: "รหัสไปรษณีย์ต้องเป็นตัวเลข 5 หลัก" };
  }
  if (clean.APP_NAME && clean.APP_NAME.length > APP_NAME_MAX_LENGTH_) {
    return { success: false, message: "ชื่อโปรแกรมต้องไม่เกิน " + APP_NAME_MAX_LENGTH_ + " ตัวอักษร" };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    writeSettingValues_(clean, user.username);
    writeAuditLog_(user, "UPDATE_SETTINGS", "SETTINGS", "อัปเดตการตั้งค่าสถานี");
    return { success: true, message: "บันทึกการตั้งค่าเรียบร้อยแล้ว" };
  } finally {
    lock.releaseLock();
  }
}

// เขียนค่าลงชีต Settings (แก้แถวเดิมหรือเพิ่มแถวใหม่) โดยไม่ลบค่าอื่น
function writeSettingValues_(map, username) {
  const sheet = getSpreadsheet_().getSheetByName("Settings");
  const data = sheet.getDataRange().getValues();
  const now = nowStr_();
  const keyToRow = {};
  for (let i = 1; i < data.length; i++) {
    keyToRow[String(data[i][0])] = i + 1;
  }
  Object.keys(map).forEach(k => {
    if (keyToRow[k]) {
      sheet.getRange(keyToRow[k], 2).setValue(sanitizeCell_(map[k]));
      sheet.getRange(keyToRow[k], 4).setValue(now);
      sheet.getRange(keyToRow[k], 5).setValue(username);
    } else {
      sheet.appendRow([k, sanitizeCell_(map[k]), "", now, username]);
    }
  });
}

// อัปโหลดโลโก้สถานี (แอดมินเท่านั้น) เก็บรหัสไฟล์ไว้ใน Settings คีย์ LOGO_FILE_ID
function saveStationLogo(token, base64Data, fileName, mimeType) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  if (!base64Data) return { success: false, message: "ไม่พบไฟล์รูปภาพ" };
  if (LOGO_MIME_TYPES_.indexOf(mimeType) === -1) {
    return { success: false, message: "รองรับเฉพาะไฟล์ PNG, JPG, WEBP หรือ GIF" };
  }
  if (String(base64Data).length > LOGO_MAX_BASE64_LENGTH_) {
    return { success: false, message: "ไฟล์โลโก้ต้องมีขนาดไม่เกิน 2 MB" };
  }
  const up = uploadAttachment(token, base64Data, fileName, mimeType, "StationLogo");
  if (!up || !up.success) return { success: false, message: "อัปโหลดโลโก้ไม่สำเร็จ" };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    writeSettingValues_({ [STATION_LOGO_KEY_]: up.fileId }, user.username);
    writeAuditLog_(user, "UPDATE_SETTINGS", "LOGO", "อัปเดตโลโก้สถานี");
    return { success: true, fileId: up.fileId, message: "บันทึกโลโก้สถานีเรียบร้อยแล้ว" };
  } finally {
    lock.releaseLock();
  }
}

function removeStationLogo(token) {
  const user = requireAuth_(token, ADMIN_ROLES_);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    writeSettingValues_({ [STATION_LOGO_KEY_]: "" }, user.username);
    writeAuditLog_(user, "UPDATE_SETTINGS", "LOGO", "ลบโลโก้สถานี");
    return { success: true, message: "ลบโลโก้สถานีเรียบร้อยแล้ว" };
  } finally {
    lock.releaseLock();
  }
}

function listAuditLogs(token, filter) {
  requireAuth_(token, ADMIN_ROLES_);
  const f = filter || {};
  const q = String(f.q || "").trim().toLowerCase();
  const action = String(f.action || "");
  const from = String(f.from || "");
  const to = String(f.to || "");
  const rows = readSheetObjects_("AuditLogs", true)
    .filter(l => AUDIT_KEEP_ACTIONS_.indexOf(String(l.Action)) !== -1)
    .filter(l => !action || String(l.Action) === action)
    .filter(l => {
      const d = String(l.Timestamp || "").slice(0, 10);
      return (!from || d >= from) && (!to || d <= to);
    })
    .filter(l => !q || `${l.Username} ${l.Action} ${l.Target} ${l.Details}`.toLowerCase().includes(q));
  rows.reverse();
  return { success: true, data: rows.slice(0, AUDIT_MAX_ROWS_), total: rows.length };
}
