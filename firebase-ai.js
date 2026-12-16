import { getAI, getGenerativeModel, GoogleAIBackend, Schema } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-ai.js";
import { app, appCheckConfigured } from "./firebase-auth.js";

if (!appCheckConfigured) {
  throw new Error("AI 尚未啟用：請先在 firebase-config.js 設定 App Check 網站金鑰。");
}

const ai = getAI(app, {
  backend: new GoogleAIBackend(),
  useLimitedUseAppCheckTokens: true
});

const categories = [
  "工程進度與校方公告", "施工噪音與環境影響", "道路通行與物品占用",
  "校園設施修繕", "餐飲與校園服務", "活動安排與校務", "其他"
];
const departments = ["總務處", "學務處", "教務處", "環安中心", "圖書館", "電算中心", "其他／不確定"];
const schema = Schema.object({
  properties: {
    title: Schema.string(),
    description: Schema.string(),
    category: Schema.enumString({ enum: categories }),
    department: Schema.enumString({ enum: departments })
  }
});
const model = getGenerativeModel(ai, {
  model: "gemini-3.5-flash-lite",
  systemInstruction: "你是中央大學校園回報文字助理。只根據使用者提供的事實整理文字，不推測責任或補造日期、人物、處室。使用繁體中文與客觀、清楚的語氣；分類和處室必須使用提供的選項，不確定時選其他。",
  generationConfig: { responseMimeType: "application/json", responseSchema: schema }
});

export async function generateIssueDraft(description) {
  const text = typeof description === "string" ? description.trim().slice(0, 5000) : "";
  if (text.length < 20) throw new Error("請先輸入至少 20 個字的問題描述。");
  const result = await model.generateContent(
    `請為以下校園回報提出建議標題、潤飾後描述、分類與承辦處室。不可補寫輸入中沒有的事實。\n\n問題描述：\n${text}\n\n分類：${categories.join("、")}\n處室：${departments.join("、")}`
  );
  const draft = JSON.parse(result.response.text());
  return {
    title: String(draft.title || "").trim().slice(0, 80),
    description: String(draft.description || "").trim().slice(0, 5000),
    category: categories.includes(draft.category) ? draft.category : "其他",
    department: departments.includes(draft.department) ? draft.department : "其他／不確定"
  };
}
