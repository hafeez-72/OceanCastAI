"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Send, Waves, Wind, RefreshCw } from "lucide-react";
import { API_BASE } from "@/lib/api";

type Props = {
  latitude: number;
  longitude: number;
};

type Message = {
  role: "user" | "assistant";
  text: string;
};

const quickQuestions = [
  "Summarize marine conditions",
  "What is the wave height?",
  "How is the wind?",
  "What is the wave trend?",
  "Explain swell conditions",
  "Is this location safe?",
];

const initialMessage: Message = {
  role: "assistant",
  text: "Hello! I'm OceanCast Marine Assistant. I can explain wave conditions, wind, swell, sea temperature and forecast trends for your selected location. Ask me anything about the marine forecast.",
};

export default function MarineAssistant({
  latitude,
  longitude,
}: Props) {
  const [messages, setMessages] = useState<Message[]>([initialMessage]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const requestControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, loading]);

  async function sendQuestion(text = question) {
    const trimmed = text.trim();

    if (!trimmed || loading) return;

    setQuestion("");
    setError("");

    setMessages((previous) => [
      ...previous,
      { role: "user", text: trimmed },
    ]);

    setLoading(true);

    const controller = new AbortController();
    requestControllerRef.current = controller;

    try {
      const params = new URLSearchParams({
        latitude: String(latitude),
        longitude: String(longitude),
        question: trimmed,
      });

      const response = await fetch(
        `${API_BASE}/api/marine/assistant?${params.toString()}`,
        {
          method: "POST",
          cache: "no-store",
          signal: controller.signal,
        }
      );

      if (!response.ok) {
        throw new Error("Assistant request failed");
      }

      const result = await response.json();

      const answer =
        result?.assistant?.answer ||
        "I couldn't generate a response for this question. Please try asking in another way.";

      setMessages((previous) => [
        ...previous,
        { role: "assistant", text: answer },
      ]);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }

      const friendlyError =
        "Marine Assistant is temporarily unavailable. Please ensure the backend is running and try again.";

      setError(friendlyError);

      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: "I'm having trouble connecting to the marine forecast service right now. Please try again in a moment.",
        },
      ]);
    } finally {
      if (requestControllerRef.current === controller) {
        requestControllerRef.current = null;
        setLoading(false);
      }
    }
  }

  function resetChat() {
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;

    setMessages([
      {
        role: "assistant",
        text: "Chat restarted. Ask me about the marine forecast at your selected coordinates.",
      },
    ]);

    setQuestion("");
    setError("");
    setLoading(false);
  }

  return (
    <section className="marine-assistant">
      <div className="assistant-header">
        <div className="assistant-title-area">
          <div className="assistant-icon">
            <Bot size={23} />
          </div>

          <div className="assistant-heading-copy">
            <div className="assistant-kicker">OCEANCAST AI</div>
            <h2>Marine Assistant</h2>
            <p>Forecast-aware marine information</p>
          </div>
        </div>

        <div className="assistant-header-actions">
          <div className="assistant-status">
            <span className="assistant-status-dot" />
            Marine AI
          </div>

          <button
            className="assistant-reset"
            onClick={resetChat}
            title="Restart conversation"
            type="button"
          >
            <RefreshCw size={15} />
            Reset
          </button>
        </div>
      </div>

      <div className="assistant-location">
        <Waves size={16} />
        <span>
          Active location: {latitude.toFixed(3)}, {longitude.toFixed(3)}
        </span>
      </div>

      <div className="assistant-prompt-heading">
        <span>QUICK QUESTIONS</span>
        <span>Choose a topic to explore</span>
      </div>

      <div className="assistant-quick-questions">
        {quickQuestions.map((item) => (
          <button
            key={item}
            className="assistant-quick-button"
            onClick={() => sendQuestion(item)}
            disabled={loading}
            type="button"
          >
            {item}
          </button>
        ))}
      </div>

      <div className="assistant-chat-label">
        <span>CONVERSATION</span>
        <span>{messages.length} messages</span>
      </div>

      <div className="assistant-messages">
        {messages.map((message, index) => (
          <div
            key={`${index}-${message.role}`}
            className={`assistant-message ${
              message.role === "user" ? "user-message" : "bot-message"
            }`}
          >
            {message.role === "assistant" && (
              <div className="message-avatar">
                <Bot size={15} />
              </div>
            )}

            <div className="message-content">
              <span className="message-author">
                {message.role === "assistant" ? "OceanCast AI" : "You"}
              </span>

              <div className="message-bubble">{message.text}</div>
            </div>
          </div>
        ))}

        {loading && (
          <div className="assistant-message bot-message">
            <div className="message-avatar">
              <Bot size={15} />
            </div>

            <div className="message-content">
              <span className="message-author">OceanCast AI</span>

              <div className="message-bubble typing-bubble">
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-text">Analyzing marine conditions...</span>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {error && (
        <div className="assistant-error" role="status">
          {error}
        </div>
      )}

      <form
        className="assistant-input-area"
        onSubmit={(e) => {
          e.preventDefault();
          sendQuestion();
        }}
      >
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about waves, wind, swell or forecast..."
          disabled={loading}
          aria-label="Ask Marine Assistant"
        />

        <button
          type="submit"
          disabled={loading || !question.trim()}
          aria-label="Send message"
          title="Send message"
        >
          <Send size={17} />
        </button>
      </form>

      <div className="assistant-disclaimer">
        <Wind size={13} />
        Forecast-based information only. Not official marine safety guidance.
      </div>
    </section>
  );
}


