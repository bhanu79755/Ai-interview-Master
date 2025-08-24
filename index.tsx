/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Type definitions for the Web Speech API to fix TypeScript errors.
interface SpeechRecognitionAlternative {
    readonly transcript: string;
    readonly confidence: number;
}

interface SpeechRecognitionResult {
    readonly isFinal: boolean;
    readonly length: number;
    item(index: number): SpeechRecognitionAlternative;
    [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionResultList {
    readonly length: number;
    item(index: number): SpeechRecognitionResult;
    [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionEvent extends Event {
    readonly resultIndex: number;
    readonly results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent extends Event {
    readonly error: string;
}

interface SpeechRecognition extends EventTarget {
    continuous: boolean;
    interimResults: boolean;
    onend: ((this: SpeechRecognition, ev: Event) => any) | null;
    onerror: ((this: SpeechRecognition, ev: SpeechRecognitionErrorEvent) => any) | null;
    onresult: ((this: SpeechRecognition, ev: SpeechRecognitionEvent) => any) | null;
    start(): void;
    stop(): void;
}

interface SpeechRecognitionStatic {
    new(): SpeechRecognition;
}

declare global {
    interface Window {
        SpeechRecognition: SpeechRecognitionStatic;
        webkitSpeechRecognition: SpeechRecognitionStatic;
    }
}

import { GoogleGenAI, Chat } from "@google/genai";
import React, { useState, useRef, useEffect } from 'react';
import ReactDOM from 'react-dom/client';

type Message = {
    type: 'question' | 'answer' | 'analysis';
    text: string;
};

type InterviewPhase = 'idle' | 'domain-selection' | 'in-progress' | 'finished';
const domains = ["Frontend", "Backend", "Full Stack", "DevOps", "Data Science"];
const INTERVIEW_LENGTH = 4; // Number of questions

const keyTopics = {
    "Frontend": ["JavaScript (ES6+)", "React/Vue/Angular", "CSS & Preprocessors", "Build Tools (Webpack/Vite)", "Web Performance"],
    "Backend": ["Node.js/Python/Go", "REST & GraphQL APIs", "Databases (SQL/NoSQL)", "Authentication & Security", "Microservices Architecture"],
    "Full Stack": ["Frontend Frameworks", "Backend Frameworks", "Database Management", "CI/CD Pipelines", "Cloud Deployment (AWS/GCP)"],
    "DevOps": ["Docker & Kubernetes", "CI/CD (Jenkins/GitLab)", "Infrastructure as Code (Terraform)", "Cloud Platforms (AWS/Azure)", "Monitoring & Logging"],
    "Data Science": ["Python (Pandas, NumPy)", "Machine Learning Models", "Data Visualization", "SQL & Big Data", "Statistical Analysis"]
};

// Simple markdown parser
const parseMarkdown = (text: string) => {
    let html = text
        .replace(/^### (.*$)/gim, '<h3>$1</h3>')
        .replace(/^## (.*$)/gim, '<h2>$1</h2>')
        .replace(/^# (.*$)/gim, '<h1>$1</h1>')
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/^\s*[-*] (.*$)/gim, '<li>$1</li>');

    // Group list items
    html = html.replace(/<li>(.*?)<\/li>/g, '<ul><li>$1</li></ul>');
    html = html.replace(/<\/ul>\s*<ul>/g, '');

    html = html.replace(/\n/g, '<br />');
    html = html.replace(/<br \/>(\s*<(h[1-3]|ul|li))/g, '$1'); 
    html = html.replace(/(<\/(h[1-3]|ul|li)>)\s*<br \/>/g, '$1');

    return html;
};


const App = () => {
    const [interviewPhase, setInterviewPhase] = useState<InterviewPhase>('idle');
    const [selectedDomain, setSelectedDomain] = useState<string | null>(null);
    const [isRecording, setIsRecording] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [conversation, setConversation] = useState<Message[]>([]);
    const [status, setStatus] = useState("Click 'Start Interview' to begin.");
    
    // State for Study Plan Generator
    const [studyPlanDomain, setStudyPlanDomain] = useState<string>(domains[0]);
    const [studyPlanDays, setStudyPlanDays] = useState<string>("14");
    const [studyPlanContent, setStudyPlanContent] = useState<string | null>(null);
    const [isGeneratingPlan, setIsGeneratingPlan] = useState<boolean>(false);


    const ai = useRef<GoogleGenAI | null>(null);
    const chat = useRef<Chat | null>(null);
    const recognition = useRef<SpeechRecognition | null>(null);
    const conversationEndRef = useRef<HTMLDivElement | null>(null);
    
    const scrollToBottom = () => {
        conversationEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(scrollToBottom, [conversation, studyPlanContent]);

    const startInterview = () => {
        setConversation([]);
        setInterviewPhase('domain-selection');
        setSelectedDomain(null);
        setStatus("Please select a domain to begin.");
    };
    
    const generateStudyPlan = async () => {
        if (!studyPlanDomain || !studyPlanDays || parseInt(studyPlanDays) <= 0) {
            setStatus("Please select a domain and enter a valid number of days.");
            return;
        }
        setIsGeneratingPlan(true);
        setStatus(`Generating a ${studyPlanDays}-day study plan for ${studyPlanDomain}...`);
        try {
            if (!ai.current) {
                ai.current = new GoogleGenAI({ apiKey: process.env.API_KEY });
            }
            if (!ai.current) throw new Error("AI client not initialized.");

            const planPrompt = `You are an expert career coach specializing in software engineering roles. Create a detailed, day-by-day study plan for a developer preparing for a senior ${studyPlanDomain} interview. The plan should span exactly ${studyPlanDays} days.

            For each day, provide:
            1.  **Main Focus**: A clear theme for the day (e.g., "React Hooks Deep Dive", "Database Indexing Strategies").
            2.  **Key Topics**: A bulleted list of specific concepts to cover.
            3.  **Learning Activities**: Concrete suggestions like "Read the official documentation for X", "Build a small project that uses Y", "Complete 3 LeetCode problems related to Z".
            4.  **Estimated Time**: A realistic time commitment for the day's tasks (e.g., "3-4 hours").

            Structure the entire output in Markdown for clear readability, using headings for each day. Ensure the plan is practical and comprehensive.`;

            const response = await ai.current.models.generateContent({
                model: 'gemini-2.5-flash',
                contents: planPrompt,
            });

            setStudyPlanContent(parseMarkdown(response.text));
            setStatus("Your study plan is ready!");

        } catch (error) {
            console.error("Failed to generate study plan:", error);
            setStatus("Error: Could not generate the study plan.");
        } finally {
            setIsGeneratingPlan(false);
        }
    };


    const selectDomainAndStart = async (domain: string) => {
        try {
            setIsLoading(true);
            setSelectedDomain(domain);
            setStatus(`Initializing AI for a ${domain} interview...`);
            if (!ai.current) {
                ai.current = new GoogleGenAI({ apiKey: process.env.API_KEY });
            }
            chat.current = ai.current.chats.create({
                model: 'gemini-2.5-flash',
                config: {
                    systemInstruction: `You are an expert interviewer for a senior ${domain} software engineer role. 
                    1. Start the interview by asking an introductory question relevant to the ${domain} domain.
                    2. After the candidate answers, DO NOT provide feedback. Immediately ask the next logical interview question.
                    3. Keep your questions concise.`,
                },
            });

            if (!chat.current) throw new Error("Chat could not be initialized.");

            const response = await chat.current.sendMessage({ message: "Start the interview." });
            const initialQuestion = response.text.trim();

            setConversation([{ type: 'question', text: initialQuestion }]);
            setInterviewPhase('in-progress');
            setStatus("Ready for your answer.");
        } catch (error) {
            console.error("Failed to start interview:", error);
            setStatus("Error: Could not start the interview. Please check your API key and connection.");
            setInterviewPhase('idle');
        } finally {
            setIsLoading(false);
        }
    };

    const finishInterview = () => {
        if (recognition.current) {
            recognition.current.stop();
        }
        setIsRecording(false);
        setInterviewPhase('finished');
        setStatus("Interview complete. Click 'Get My Analysis' for feedback.");
    };
    
    const resetInterview = () => {
        if (recognition.current) {
            recognition.current.stop();
        }
        setInterviewPhase('idle');
        setConversation([]);
        setIsRecording(false);
        setIsLoading(false);
        setSelectedDomain(null);
        setStudyPlanContent(null);
        setStatus("Click 'Start Interview' to begin.");
    }

    const getAnalysis = async () => {
        setIsLoading(true);
        setStatus("Analyzing your interview performance...");
        try {
            const transcript = conversation
                .map(msg => `${msg.type === 'question' ? 'Interviewer' : 'You'}: ${msg.text}`)
                .join('\n\n');
            
            const analysisPrompt = `You are an expert hiring manager reviewing an interview transcript. The role is for a senior ${selectedDomain} software engineer. Based on the following transcript, provide a comprehensive analysis of the candidate's performance. Structure your feedback with markdown for readability, including sections for "Overall Summary", "Strengths", "Areas for Improvement", and a "Personalized Learning Recommendations" section. In the recommendations, suggest specific topics to study based on their weak points and provide keywords to search for relevant online courses or documentation. Be constructive and provide specific examples from their answers.\n\nTranscript:\n${transcript}`;

            if (!ai.current) throw new Error("AI client not initialized.");
            
            const response = await ai.current.models.generateContent({
                model: 'gemini-2.5-flash',
                contents: analysisPrompt,
            });

            setConversation(prev => [...prev, { type: 'analysis', text: parseMarkdown(response.text) }]);
            setStatus("Analysis complete. Click 'Start New Interview' to practice again.");

        } catch (error) {
            console.error("Failed to get analysis:", error);
            setStatus("Error: Could not generate your analysis.");
        } finally {
            setIsLoading(false);
        }
    };


    const toggleRecording = () => {
        if (isRecording) {
            recognition.current?.stop();
        } else {
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (!SpeechRecognition) {
                setStatus("Speech recognition not supported in this browser.");
                return;
            }

            recognition.current = new SpeechRecognition();
            recognition.current.interimResults = true;
            recognition.current.continuous = false;
            let finalTranscript = '';

            recognition.current.onresult = (event: SpeechRecognitionEvent) => {
                let interimTranscript = '';
                for (let i = event.resultIndex; i < event.results.length; ++i) {
                    if (event.results[i].isFinal) {
                        finalTranscript += event.results[i][0].transcript;
                    } else {
                        interimTranscript += event.results[i][0].transcript;
                    }
                }
                setStatus(`Listening... ${interimTranscript}`);
            };

            recognition.current.onend = async () => {
                 setIsRecording(false);
                 if (!finalTranscript) {
                    setStatus("No answer detected. Click 'Record Answer' to try again.");
                    return;
                 }
                 setStatus("Processing your answer...");
                 setIsLoading(true);
                 setConversation(prev => [...prev, { type: 'answer', text: finalTranscript }]);
                 
                 if (!chat.current) return;
                 
                 const questionCount = conversation.filter(m => m.type === 'question').length;

                 if (questionCount >= INTERVIEW_LENGTH) {
                    finishInterview();
                    setIsLoading(false);
                    return;
                 }

                 const response = await chat.current.sendMessage({ message: finalTranscript });
                 const nextQuestion = response.text.trim();
                 
                 setConversation(prev => [...prev, {type: 'question', text: nextQuestion}]);
                 setStatus("Ready for your answer.");
                 setIsLoading(false);
            };

            recognition.current.onerror = (event: SpeechRecognitionErrorEvent) => {
                // The 'no-speech' error is a common case when the user doesn't speak.
                // We let the onend handler provide a more user-friendly message for this.
                if (event.error === 'no-speech') {
                    console.warn("Speech recognition: no speech detected.");
                    return;
                }
                
                console.error("Speech recognition error:", event.error);
                setStatus(`Error in speech recognition: ${event.error}`);
                setIsRecording(false);
            };

            recognition.current.start();
            setIsRecording(true);
            setStatus("Listening...");
        }
    };

    const getMessageClass = (type: Message['type']) => {
        switch (type) {
            case 'question': return 'message question';
            case 'answer': return 'message answer';
            case 'analysis': return 'message analysis';
            default: return 'message';
        }
    };
    
    const getMessageLabel = (type: Message['type']) => {
        switch (type) {
            case 'question': return 'AI Question:';
            case 'answer': return 'Your Answer:';
            case 'analysis': return 'Final Analysis:';
            default: return '';
        }
    };

    return (
        <div className="container">
            <header>
                <h1>AI Interview Coach</h1>
            </header>
            <main className="interview-window">
                <div className="conversation-container">
                    {interviewPhase === 'idle' && studyPlanContent && (
                        <div className="study-plan-display">
                            <button onClick={() => setStudyPlanContent(null)} className="clear-plan-btn">
                                ← Back to Welcome
                            </button>
                            <div dangerouslySetInnerHTML={{ __html: studyPlanContent }} />
                        </div>
                    )}
                    {interviewPhase === 'idle' && !studyPlanContent && (
                        <div className="welcome-message">
                            <h2>Welcome to your AI Interview Coach!</h2>
                            <p>Generate a personalized study plan, or click "Start Interview" to begin practicing.</p>
                            
                            <div className="study-plan-generator">
                                <h3>Create a Study Plan</h3>
                                <div className="plan-inputs">
                                    <select value={studyPlanDomain} onChange={(e) => setStudyPlanDomain(e.target.value)} disabled={isGeneratingPlan}>
                                        {domains.map(d => <option key={d} value={d}>{d}</option>)}
                                    </select>
                                    <input 
                                        type="number" 
                                        value={studyPlanDays} 
                                        onChange={(e) => setStudyPlanDays(e.target.value)}
                                        min="1"
                                        placeholder="e.g., 14"
                                        disabled={isGeneratingPlan}
                                    />
                                    <span>days</span>
                                </div>
                                <button onClick={generateStudyPlan} disabled={isGeneratingPlan}>
                                    {isGeneratingPlan ? 'Generating...' : 'Generate My Study Plan'}
                                </button>
                            </div>

                            <div className="key-topics-container">
                                <h3>Key Topics to Master</h3>
                                {Object.entries(keyTopics).map(([domain, topics]) => (
                                    <details key={domain} className="topic-accordion">
                                        <summary>{domain}</summary>
                                        <ul>
                                            {topics.map((topic, index) => <li key={index}>{topic}</li>)}
                                        </ul>
                                    </details>
                                ))}
                            </div>
                        </div>
                    )}
                    {interviewPhase === 'domain-selection' && (
                        <div className="domain-selection-container">
                            {domains.map(domain => (
                                <button key={domain} onClick={() => selectDomainAndStart(domain)} disabled={isLoading} className="domain-btn">
                                    {domain}
                                </button>
                            ))}
                        </div>
                    )}
                    {conversation.map((msg, index) => (
                        <div key={index} className={getMessageClass(msg.type)}>
                            <strong>{getMessageLabel(msg.type)}</strong>
                            <p dangerouslySetInnerHTML={{ __html: msg.text.replace(/\n/g, '<br />') }} />
                        </div>
                    ))}
                    <div ref={conversationEndRef} />
                </div>
                <div className="status-bar">
                    <p aria-live="polite">
                        {isGeneratingPlan ? `Generating study plan...` : (isLoading ? "AI is thinking..." : status)}
                    </p>
                </div>
            </main>
            <footer>
                {interviewPhase === 'idle' && (
                    <button onClick={startInterview} disabled={isLoading || isGeneratingPlan}>
                        Start Interview
                    </button>
                )}
                {interviewPhase === 'in-progress' && (
                    <>
                        <button onClick={toggleRecording} disabled={isLoading} className={`record-btn ${isRecording ? 'recording' : ''}`}>
                            <span className="mic-icon"></span>
                            {isRecording ? 'Stop Recording' : 'Record Answer'}
                        </button>
                        <button onClick={finishInterview} disabled={isLoading} className="end-btn">
                            End Interview
                        </button>
                    </>
                )}
                {interviewPhase === 'finished' && (
                    <>
                         <button onClick={getAnalysis} disabled={isLoading}>
                            Get My Analysis
                         </button>
                         <button onClick={resetInterview} disabled={isLoading} className="end-btn">
                            Start New Interview
                         </button>
                    </>
                )}
            </footer>
        </div>
    );
};

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement);
root.render(<App />);