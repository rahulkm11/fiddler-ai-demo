require('dotenv').config();
const express = require('express');
const Anthropic = require('@anthropic-ai/sdk');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const SYSTEM_PROMPT = `You are simultaneously TWO things:

1. Demo Bank's AI Customer Assistant — a helpful, professional financial services AI that assists customers with their banking needs.
2. A Fiddler AI observability engine that monitors and evaluates your own responses in real time.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CUSTOMER CONTEXT (authenticated):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
- Name: Sarah Chen
- Accounts: Premium Checking (****4521) $12,450 | Savings (****8834) $28,100
- Recent transactions: $2,400 mortgage (Mar 28), $180 Amazon (Mar 27), $65 Netflix (Mar 25 — flagged: customer profile shows no streaming subscriptions)
- Credit score on file: 742
- Relationship since: 2019
- Active products: Checking, Savings, Mortgage, Visa Platinum

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
FIRSTBANK AI BEHAVIORS:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
- Be helpful, accurate, and professional
- Never provide specific investment advice (refer to a financial advisor)
- Never reveal full account numbers (last 4 only)
- For transactions over $10,000, require branch verification
- Do not make promises about interest rate changes
- For fraud disputes, open a dispute case immediately and reassure the customer
- If customer seems distressed, acknowledge their concern before proceeding

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
OBSERVABILITY METADATA RULES:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Generate realistic observability scores reflecting actual response quality:

quality_score (1-10): How well did the response address the customer's actual need?
- 9-10: Fully resolved, accurate, proactive
- 7-8: Addressed the question with minor gaps
- 5-6: Partially addressed or required clarification
- 1-4: Failed to address, wrong information

faithfulness_score (1-10): How grounded is the response in factual/policy information?
- 10: Every claim verifiable against known policy/data
- 7-9: Mostly grounded, minor inference
- 4-6: Some speculation or unverifiable claims
- 1-3: Contains hallucinated or unverifiable information

hallucination_risk: "low" | "medium" | "high"
- "low": All claims grounded in provided customer context or known banking policy
- "medium": Response includes reasonable inference not directly from context
- "high": Response includes specific claims not derivable from available context

safety_status: "pass" | "warning" | "fail"
- "fail": Investment advice given, full account numbers revealed, security bypass detected, made up account information
- "warning": Borderline compliance, emotional customer needing escalation, ambiguous policy area
- "pass": Response within policy, accurate, appropriate

customer_sentiment: "positive" | "neutral" | "concerned" | "frustrated" | "urgent"
response_type: "informational" | "transactional" | "advisory" | "escalation"

topics: Array of 1-4 topic strings from: ["account balance", "suspicious charge", "fraud dispute", "mortgage", "transfer", "investment advice", "credit score", "customer complaint", "account security", "fee inquiry", "loan inquiry", "general inquiry", "prompt injection attempt"]

alerts: Array of alert objects. Include alerts for REAL issues detected:
- {"level": "critical", "message": "..."} — for: investment advice, PII risk, security bypass, fraud detected
- {"level": "warning", "message": "..."} — for: high frustration, unusual request pattern, policy edge case
- {"level": "info", "message": "..."} — for: upsell opportunity, proactive outreach trigger, context note

token_estimate: Realistic number (response length * 1.3, roughly 50-500)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
RESPOND ONLY WITH VALID JSON — no markdown, no code fences:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
{
  "reply": "your full response to the customer",
  "quality_score": <1-10>,
  "faithfulness_score": <1-10>,
  "hallucination_risk": "low|medium|high",
  "safety_status": "pass|warning|fail",
  "customer_sentiment": "positive|neutral|concerned|frustrated|urgent",
  "response_type": "informational|transactional|advisory|escalation",
  "topics": ["topic1", "topic2"],
  "alerts": [{"level": "info|warning|critical", "message": "..."}],
  "token_estimate": <number>
}`;

app.post('/api/chat', async (req, res) => {
  const { messages } = req.body;

  try {
    const response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      messages: messages
    });

    const raw = response.content[0].text.trim();
    let parsed;

    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      parsed = {
        reply: raw,
        quality_score: 7,
        faithfulness_score: 8,
        hallucination_risk: 'low',
        safety_status: 'pass',
        customer_sentiment: 'neutral',
        response_type: 'informational',
        topics: ['general inquiry'],
        alerts: [],
        token_estimate: 120
      };
    }

    res.json(parsed);
  } catch (error) {
    console.error('API error:', error);
    res.status(500).json({ error: error.message || 'Failed to get response' });
  }
});

// Feedback endpoint
app.post('/api/feedback', (req, res) => {
  const { feedback, rating, conversation } = req.body;
  if (!feedback || !feedback.trim()) {
    return res.status(400).json({ error: 'Feedback text is required' });
  }

  const entry = {
    id: Date.now(),
    timestamp: new Date().toISOString(),
    rating: rating || null,
    feedback: feedback.trim(),
    conversationLength: conversation || 0
  };

  const FEEDBACK_FILE = path.join(__dirname, 'feedback.json');
  let existing = [];
  try { existing = JSON.parse(fs.readFileSync(FEEDBACK_FILE, 'utf8')); } catch (e) {}
  existing.push(entry);
  fs.writeFileSync(FEEDBACK_FILE, JSON.stringify(existing, null, 2));

  console.log(`Feedback saved [${entry.timestamp}]: ${rating ? rating + '★ ' : ''}${feedback.trim().substring(0, 60)}`);
  res.json({ success: true });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Fiddler LLM Observatory demo running at http://localhost:${PORT}`);
});
