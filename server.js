const express = require("express");
const cors = require("cors");
const path = require("path");

const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));

// แสดงหน้าเว็บจากไฟล์ index.html
app.use(express.static(__dirname));

const PROVIDERS = {
  openrouter: {
    key: "OPENROUTER_API_KEY",
    url: "https://openrouter.ai/api/v1/chat/completions",
    defaultModel: "cognitivecomputations/dolphin-mistral-24b-venice-edition:free"
  },
  groq: {
    key: "GROQ_API_KEY",
    url: "https://api.groq.com/openai/v1/chat/completions",
    defaultModel: "openai/gpt-oss-20b"
  },
  gemini: {
    key: "GEMINI_API_KEY",
    defaultModel: "gemini-3.8-flash"
  }
};

// เปิดหน้าแรก
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// API สำหรับแชต AI
app.post("/api/chat", async (req, res) => {
  try {
    const {
      provider = "openrouter",
      model,
      messages
    } = req.body;

    const config = PROVIDERS[provider];

    if (!config) {
      return res.status(400).json({
        error: "ไม่รู้จักผู้ให้บริการ AI นี้"
      });
    }

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "ข้อความไม่ถูกต้อง"
      });
    }

    const apiKey = process.env[config.key];

    if (!apiKey) {
      return res.status(500).json({
        error: `ยังไม่ได้ตั้งค่า ${config.key} ใน Render`
      });
    }

    const selectedModel = model || config.defaultModel;

    let response;
    let data;

    if (provider === "gemini") {
      const systemMessage = messages.find(
        m => m.role === "system"
      );

      const contents = messages
        .filter(m => m.role !== "system")
        .map(m => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: String(m.content || "") }]
        }));

      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(selectedModel)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
          },
          body: JSON.stringify({
            systemInstruction: systemMessage
              ? { parts: [{ text: systemMessage.content }] }
              : undefined,
            contents,
            generationConfig: {
              temperature: 0.9
            }
          })
        }
      );

      data = await response.json();

      if (!response.ok) {
        return res.status(response.status).json({
          error: data.error?.message || "Gemini ตอบกลับผิดพลาด"
        });
      }

      const text = data.candidates?.[0]?.content?.parts
        ?.map(p => p.text || "")
        .join("");

      return res.json({
        choices: [{
          message: {
            role: "assistant",
            content: text || ""
          }
        }]
      });
    }

    response = await fetch(config.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        ...(provider === "openrouter" ? {
          "HTTP-Referer": process.env.SITE_URL || "http://localhost:3000",
          "X-Title": "My Roleplay"
        } : {})
      },
      body: JSON.stringify({
        model: selectedModel,
        messages,
        temperature: 0.9
      })
    });

    data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "AI ตอบกลับผิดพลาด"
      });
    }

    res.json(data);

  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "เซิร์ฟเวอร์เชื่อมต่อไม่ได้"
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log("My Roleplay is running on port " + PORT);
});
