import OpenAI from "openai";

export const aiClientFun = async (sys_model, prompt, message) => {
  try {
    // Things needed to configure us as Model, Prompt, Chat List
    const client = new OpenAI({
      baseURL: "https://api.inferray.com/v1",
      apiKey: process.env.INFERRAY_API_KEY,
    });

    const resp = await client.chat.completions.create({
      model: sys_model || "deepseek-v4.1-flash",
      messages: [
        { role:"system", content: prompt || "You are Helpful AI assistant." },
        { role: "user", content: message || "Hey!" },
      ],
    });

    const response = resp.choices[0].message.content || null;
    console.log(response)

    if (null) {
      return null;
    }
    return response || "No Response.";
  } catch (e) {
    return e.message || "@ERROR";
  } 
};
