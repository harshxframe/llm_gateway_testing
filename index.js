import express from "express";
import dotenv from "dotenv";
dotenv.config();
import { aiClientFun } from "./aiClient.js";

const PORT = process.env.PORT || 2000;

const app = express();
app.use(express.json());
app.use(express.urlencoded({extended:true}));

app.get("/health", (req, res) => {
  res.send("Server is healty and running!");
});

app.post("/ai", async (req, res) => {
  const { msg = null } = req.body || {};

  if (!msg) {
    return res.send("msg payload is null.");
  }

  console.time("ProccessAI");
  const response = await aiClientFun(
    "deepseek-v4.1-flash",
    "You are helpful assistant",
    msg,
  );
  console.timeEnd("ProccessAI");

  return res.send({ response: response });
});

app.listen(PORT, () => {
  console.log("Server Started at:" + PORT);
});
