"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Bot, Check, ChevronDown, Headphones, Mic, MicOff, Send, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Message = { id: number; role: "agent" | "user"; text: string };
type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

const quickPrompts = ["Show sales summary", "Find overdue invoices", "Explain this report"];

export default function AIAgentLauncher() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"chat" | "talk">("chat");
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { id: 1, role: "agent", text: "Hi! I am your FactoryOS agent. I can help you understand sales, reports, invoices, and your workspace." },
  ]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => () => recognitionRef.current?.stop(), []);

  const ask = (value = input) => {
    const question = value.trim();
    if (!question) return;
    setMessages((current) => [...current, { id: Date.now(), role: "user", text: question }]);
    setInput("");
    window.setTimeout(() => setMessages((current) => [...current, { id: Date.now() + 1, role: "agent", text: "I can help with that. Connect an AI provider from Settings to receive live answers from your FactoryOS data." }]), 450);
  };

  const toggleListening = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const speechWindow = window as Window & { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
    const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setMode("talk");
      return;
    }
    const recognition = new Recognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.onresult = (event) => setInput(Array.from(event.results).map((result) => result[0]?.transcript || "").join(" "));
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  return <>
    <motion.button initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} whileHover={{ scale: 1.06 }} whileTap={{ scale: 0.94 }} onClick={() => setOpen((current) => !current)} className="ai-agent-launcher" aria-label={open ? "Close AI agent" : "Open AI agent"} aria-expanded={open}>
      <span className="ai-agent-pulse" />
      {open ? <X size={23} /> : <Bot size={25} />}
      {!open && <span className="ai-agent-status"><span />AI Agent</span>}
    </motion.button>

    <AnimatePresence>
      {open && <motion.section initial={{ opacity: 0, y: 18, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 18, scale: 0.96 }} transition={{ duration: 0.2 }} className="ai-agent-panel" role="dialog" aria-label="FactoryOS AI agent">
        <div className="ai-agent-panel-header"><div className="flex items-center gap-3"><div className="ai-agent-avatar"><Sparkles size={18} /></div><div><p className="text-sm font-semibold text-white">FactoryOS Agent</p><p className="mt-0.5 flex items-center gap-1 text-[11px] text-emerald-300"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Ready to help</p></div></div><button onClick={() => setOpen(false)} className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white" aria-label="Close AI agent"><ChevronDown size={18} /></button></div>
        <div className="ai-agent-tabs"><button className={mode === "chat" ? "active" : ""} onClick={() => setMode("chat")}><Bot size={15} />Chat</button><button className={mode === "talk" ? "active" : ""} onClick={() => setMode("talk")}><Headphones size={15} />Talk</button></div>
        {mode === "chat" ? <><div className="ai-agent-messages">{messages.map((message) => <div key={message.id} className={`ai-agent-message ${message.role === "user" ? "user" : "agent"}`}>{message.role === "agent" && <div className="ai-agent-mini-icon"><Sparkles size={12} /></div>}<p>{message.text}</p>{message.role === "agent" && <Check size={13} className="ai-agent-check" />}</div>)}</div><div className="ai-agent-prompts">{quickPrompts.map((prompt) => <button key={prompt} onClick={() => ask(prompt)}>{prompt}</button>)}</div><div className="ai-agent-composer"><input value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") ask(); }} placeholder="Ask your agent..." aria-label="Ask your agent" /><button onClick={toggleListening} className={listening ? "listening" : ""} aria-label={listening ? "Stop listening" : "Use voice input"}>{listening ? <MicOff size={16} /> : <Mic size={16} />}</button><button onClick={() => ask()} aria-label="Send message"><Send size={16} /></button></div></> : <div className="ai-agent-talk"><div className={`ai-agent-orb ${listening ? "listening" : ""}`}><span><Mic size={28} /></span></div><h3>{listening ? "Listening..." : "Talk to your agent"}</h3><p>{listening ? "Speak naturally. I will turn your voice into a question." : "Use your microphone to ask about sales, invoices, or reports."}</p><button onClick={toggleListening} className={`ai-agent-talk-button ${listening ? "listening" : ""}`}>{listening ? <><MicOff size={17} />Stop listening</> : <><Mic size={17} />Start talking</>}</button><span className="text-[10px] text-slate-600">Voice input uses your browser permission</span></div>}
        <div className="ai-agent-footer"><span>Private workspace assistant</span><span className="flex items-center gap-1"><Sparkles size={11} /> FactoryOS</span></div>
      </motion.section>}
    </AnimatePresence>
  </>;
}
