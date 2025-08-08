"use client";
import React, { useState, useEffect, useRef } from "react";

// Type for a PDF file upload state
interface UploadedFile {
  file: File;
  name: string;
  parsedText: string;
}

// Type for a message
interface Message {
  id: string;
  text: string;
  sender: "user" | "ai";
  timestamp: Date;
}

const GEMINI_API_KEY = "AIzaSyBNQZNrz_0Pacf8vfaH_DSMFMTPuDa1VI8";
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`;

declare global {
  interface Window {
    pdfjsLib: any;
  }
}

const App: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState<string>('');
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [uploadedFile, setUploadedFile] = useState<UploadedFile | null>(null);
  const [pdfLoaded, setPdfLoaded] = useState<boolean>(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load pdf.js via CDN on mount
  useEffect(() => {
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.min.js';
    script.onload = () => {
      if (window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js';
        setPdfLoaded(true);
      }
    };
    document.body.appendChild(script);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);
  
  // Parse PDF using pdf.js from CDN
  const parsePdf = async (file: File): Promise<string> => {
    if (!pdfLoaded || !window.pdfjsLib) {
      console.error("PDF.js not loaded yet.");
      return "";
    }
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = window.pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    let allText = "";
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const txt = await page.getTextContent();
      const pageText = txt.items.map((item: any) => item.str).join(" ");
      allText += pageText + "\n";
    }
    console.log("PDF Content:\n", allText);
    return allText;
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files[0]) {
      const file = files[0];
      const parsedText = await parsePdf(file);
      setUploadedFile({ file, name: file.name, parsedText });
    }
  };

  // Helper: Build Gemini API 'contents' with user/ai messages, but
  // for the most recent user message, append the PDF content (if any)
  const buildGeminiContents = (msgs: Message[], pdfText: string | null) =>
    msgs.map((msg, idx) => {
      // For the latest user message, append PDF text if available
      if (
        idx === msgs.length - 1 &&
        msg.sender === "user" &&
        pdfText &&
        pdfText.trim()
      ) {
        return {
          role: "user",
          parts: [{ text: `${msg.text}\n${pdfText}` }],
        };
      }
      return {
        role: msg.sender === "user" ? "user" : "model",
        parts: [{ text: msg.text }],
      };
    });

  // On sending: add user message to UI, send to API with parsed PDF if available
  const handleSendMessage = async () => {
    if (input.trim() === "") return;

    const newUserMessage: Message = {
      id: Date.now().toString(),
      text: input,
      sender: "user",
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, newUserMessage]);
    setInput('');
    setIsTyping(true);

    // Only include PDF text with this message if there is a PDF uploaded
    const pdfText = uploadedFile?.parsedText ?? null;
    const messagesForAPI = [...messages, newUserMessage];
    const apiPayload = {
      contents: buildGeminiContents(messagesForAPI, pdfText),
    };

    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-goog-api-key": GEMINI_API_KEY,
        },
        body: JSON.stringify(apiPayload),
      });
      if (!res.ok) throw new Error("Gemini API call failed");
      type GeminiResponse = {
        candidates: {
          content: {
            parts: { text: string }[];
            role: string;
          }
        }[];
      };
      const data: GeminiResponse = await res.json();
      const aiText =
        data?.candidates?.[0]?.content?.parts?.[0]?.text ??
        "AI did not return a response.";
      const newAiMessage: Message = {
        id: (Date.now() + 1).toString(),
        text: aiText,
        sender: "ai",
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, newAiMessage]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 2).toString(),
          text: "Something went wrong. Please try again.",
          sender: "ai",
          timestamp: new Date(),
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleSendMessage();
  };

  return (
    <div className="flex flex-col h-screen bg-gradient-to-b from-purple-400 to-blue-400 dark:bg-gray-900 font-sans antialiased">
      <div className="flex flex-col flex-grow w-full max-w-3xl mx-auto bg-white dark:bg-gray-800 shadow-lg rounded-lg overflow-hidden my-4 md:my-8">
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 text-white p-4 rounded-t-lg shadow-md flex items-center justify-between">
          <h1 className="text-xl font-bold">My Ai Chatbot</h1>
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
          </svg>
        </div>

        {/* Message Area */}
        <div className="flex-grow p-4 overflow-y-auto space-y-4 custom-scrollbar">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${message.sender === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[70%] p-3 rounded-lg shadow-md ${
                  message.sender === "user"
                    ? "bg-gradient-to-b from-blue-400 to-blue-200 text-white rounded-br-none"
                    : "bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 rounded-bl-none"
                }`}
              >
                <p className="text-sm">{message.text}</p>
                <span className="text-xs opacity-75 mt-1 block">
                  {message.timestamp.toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            </div>
          ))}
          {isTyping && (
            <div className="flex justify-start">
              <div className="max-w-[70%] p-3 rounded-lg shadow-md bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 rounded-bl-none">
                <p className="text-sm">Just a second...</p>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input and File Upload Area */}
        <div className="p-4 border-t border-gray-200 dark:border-gray-700 flex flex-col gap-2 bg-white dark:bg-gray-800 rounded-b-lg">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Type your message..."
              className="flex-grow p-3 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white text-gray-900"
              disabled={isTyping}
            />
            <button
              onClick={handleSendMessage}
              className="px-5 py-3 bg-gradient-to-b from-blue-200 to-blue-500 text-white rounded-lg shadow-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all duration-200 ease-in-out"
              disabled={isTyping}
            >
              Send
            </button>
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center cursor-pointer">
              <span className="mr-2 text-gray-700 dark:text-gray-300 bg-gray-200 dark:bg-gray-600 rounded-md px-2 py-1 hover:bg-gray-300">
                Upload PDF
              </span>
              <input
                type="file"
                accept="application/pdf"
                onChange={handleFileChange}
                className="hidden"
                disabled={!pdfLoaded}
              />
            </label>
            {uploadedFile && (
              <span className="text-green-600 dark:text-green-400 text-sm">
                {uploadedFile.name} uploaded
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;
