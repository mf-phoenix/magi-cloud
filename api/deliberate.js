export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const question = (req.body?.q || "").trim();
  if (!question) {
    return res.status(400).json({ error: "議題が空です。" });
  }

  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(500).json({ error: "GEMINI_API_KEY が未設定です。" });
  }

  // 無料枠対応モデル（必要に応じて変更）
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const prompt = `
あなたはエヴァンゲリオン風の合議システム「MAGI」です。
次の議題について、3つの独立した人格の視点から1回の推論で同時に審議し、指定のJSON形式のみで返してください。

議題: 「${question}」

各機体の人格:
- MELCHIOR-1（科学者・論理・効率・データ重視）
- BALTHASAR-2（母・安全・安定・持続可能性重視）
- CASPER-3（女・感情・直感・人間らしさ・変化重視）

出力JSONスキーマ（余計なマークダウンや説明は書かずJSONのみ）:
{
  "proposition": "命題として整えた短い表現",
  "votes": [
    {
      "name": "MELCHIOR-1",
      "vote": "承認 または 否認",
      "summary": "1文要約",
      "pro_point": "賛成根拠（簡潔に）",
      "con_point": "反対根拠（簡潔に）",
      "reason": "詳細理由"
    },
    {
      "name": "BALTHASAR-2",
      "vote": "承認 または 否認",
      "summary": "1文要約",
      "pro_point": "賛成根拠（簡潔に）",
      "con_point": "反対根拠（簡潔に）",
      "reason": "詳細理由"
    },
    {
      "name": "CASPER-3",
      "vote": "承認 または 否認",
      "summary": "1文要約",
      "pro_point": "賛成根拠（簡潔に）",
      "con_point": "反対根拠（簡潔に）",
      "reason": "詳細理由"
    }
  ],
  "overall_short": "総合結論（1〜2文）",
  "overall_detail": "3機の意見を踏まえた総合詳細"
}
`.trim();

  try {
    const apiRes = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.7
        }
      })
    });

    if (!apiRes.ok) {
      const errText = await apiRes.text();
      return res.status(apiRes.status).json({ error: `Gemini API エラー: ${errText}` });
    }

    const raw = await apiRes.json();
    const text = raw.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const data = JSON.parse(text);

    // 多数決の集計はサーバー側で確実に計算
    const votes = Array.isArray(data.votes) ? data.votes : [];
    const approveCount = votes.filter((v) => v.vote === "承認").length;
    const rejectCount = votes.length - approveCount;

    return res.status(200).json({
      model,
      proposition: data.proposition || question,
      votes,
      approve_count: approveCount,
      reject_count: rejectCount,
      final_result: approveCount >= 2 ? "可決" : "否決",
      overall_short: data.overall_short || "",
      overall_detail: data.overall_detail || ""
    });
  } catch (e) {
    return res.status(500).json({ error: `サーバーエラー: ${e.message}` });
  }
}
