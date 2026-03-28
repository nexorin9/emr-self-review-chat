# EMR Self-Review Chat (Real-time EMR Self-Review System)

[![npm version](https://img.shields.io/npm/v/emr-self-review-chat.svg)](https://www.npmjs.com/package/emr-self-review-chat)
[![Build Status](https://img.shields.io/badge/build-passing-brightgreen.svg)](https://github.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js >=18.0.0](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)](https://nodejs.org/)

During EMR (Electronic Medical Record) writing, an LLM performs real-time analysis of text consistency, information completeness, and temporal logic contradictions, generating a "self-assessment credibility report" and real-time rectification suggestions, transforming post-hoc quality control into real-time human-machine collaborative self-review during the writing process.

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        EMR Self-Review Chat                      │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐     │
│  │   Web UI     │    │   CLI        │    │   API        │     │
│  │  (EJS+JS)    │    │ (Commander)  │    │ (Express)    │     │
│  └──────┬───────┘    └──────┬───────┘    └──────┬───────┘     │
│         │                   │                   │              │
│         └───────────────────┼───────────────────┘              │
│                             │                                  │
│                    ┌────────▼────────┐                        │
│                    │  WebSocket Hub  │                        │
│                    └────────┬────────┘                        │
│                             │                                  │
│         ┌───────────────────┼───────────────────┐              │
│         │                   │                   │              │
│  ┌──────▼───────┐   ┌──────▼───────┐   ┌──────▼───────┐     │
│  │   Session    │   │    Cache     │   │     LLM      │     │
│  │   Manager    │   │   Manager    │   │   Service    │     │
│  └──────────────┘   └──────────────┘   └──────┬───────┘     │
│                                                │              │
│                                 ┌──────────────▼──────────────┐ │
│                                 │       Note Analyzer        │ │
│                                 │  ┌─────────────────────┐    │ │
│                                 │  │ Consistency Check  │    │ │
│                                 │  │ Completeness Check │    │ │
│                                 │  │ Temporal Logic      │    │ │
│                                 │  │ Contradiction Detect│    │ │
│                                 │  └─────────────────────┘    │ │
│                                 └─────────────────────────────┘ │
│                                                                  │
│                                 ┌─────────────────────────────┐ │
│                                 │     OpenAI API (GPT-4)     │ │
│                                 └─────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

## Features

- **Real-time Self-Review**: Input EMR text fragments, receive real-time analysis results and conversational rectification suggestions
- **Multi-dimensional Detection**: Consistency check, contradiction identification, information gap detection, temporal logic verification
- **Streaming Output**: WebSocket real-time streaming of analysis results
- **Multiple Modes**: Web interface, CLI command line, API interface
- **Batch Analysis**: Support CSV/JSON batch import for EMR analysis
- **Credibility Scoring**: 0-100 comprehensive score with Excellent/Good/Average/Needs Improvement ratings
- **Export Reports**: HTML, Markdown, JSON multi-format export

## Tech Stack

- **Backend**: Node.js + TypeScript + Express + WebSocket
- **Frontend**: EJS templates + Vanilla JavaScript
- **LLM**: OpenAI API (GPT-4/GPT-3.5)
- **CLI**: Commander.js

## Quick Start

### Requirements

- Node.js >= 18.0.0
- OpenAI API Key

### Installation

```bash
npm install
```

### Configuration

Copy `.env.example` to `.env` and add your OpenAI API Key:

```bash
cp .env.example .env
```

Edit `.env`:

```env
OPENAI_API_KEY=your_api_key_here
OPENAI_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4
LLM_TEMPERATURE=0.3
LLM_MAX_TOKENS=2000
PORT=3000
```

### Start Web Service

```bash
npm run dev
```

Visit http://localhost:3000

## Usage Flow

```
┌──────────────────────────────────────────────────────────────────┐
│                      Web Mode Usage Flow                          │
├──────────────────────────────────────────────────────────────────┤
│                                                                   │
│  1. Start the service                                             │
│     └─> npm run dev                                               │
│                                                                   │
│  2. Open browser at http://localhost:3000                        │
│     └─> Display EMR self-review main interface                    │
│                                                                   │
│  3. Input EMR text                                                │
│     └─> Enter or paste EMR content in the left text box          │
│     └─> Support Ctrl+Enter for quick submit                      │
│     └─> Auto-save draft to localStorage                           │
│                                                                   │
│  4. Real-time analysis                                            │
│     └─> Click "Start Analysis" button                            │
│     └─> Establish WebSocket connection                            │
│     └─> Receive streaming analysis results (typewriter effect)    │
│                                                                   │
│  5. View results                                                   │
│     └─> Credibility score (0-100)                                 │
│     └─> Issue list (consistency/completeness/temporal logic/      │
│         contradictions)                                           │
│     └─> Rectification suggestions                                  │
│                                                                   │
│  6. Export report                                                  │
│     └─> Support PDF / Markdown / JSON / clipboard copy            │
│                                                                   │
└──────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────┐
│                      CLI Mode Usage Flow                          │
├──────────────────────────────────────────────────────────────────┤
│                                                                   │
│  1. Single EMR analysis                                           │
│     └─> npm run cli -- analyze "EMR text"                         │
│     └─> npm run cli -- analyze -f ./data/sample-input/xxx.txt     │
│                                                                   │
│  2. Batch analysis                                                │
│     └─> npm run cli -- batch -f ./data/batch-input/xxx.json       │
│     └─> npm run cli -- batch -f ./data/batch-input/xxx.csv        │
│                                                                   │
│  3. View help                                                     │
│     └─> npm run cli -- --help                                     │
│                                                                   │
└──────────────────────────────────────────────────────────────────┘
```

### Using CLI

```bash
# Single EMR analysis
npm run cli -- analyze "Male patient, 65 years old, admitted for chest pain for 2 hours..."

# Read from file
npm run cli -- analyze -f ./data/sample-input/sample-notes.txt

# Batch analysis
npm run cli -- batch -f ./data/batch-input/batch-sample.json

# Output format
npm run cli -- analyze "EMR text" -o markdown
npm run cli -- analyze "EMR text" -o json
```

### API Endpoints

```bash
# Create session
POST /api/sessions

# Get session
GET /api/sessions/:id

# WebSocket real-time analysis
WS /ws/sessions/:id
```

## Project Structure

```
emr-self-review-chat/
├── src/
│   ├── cache/          # LLM response cache
│   ├── cli/            # CLI command tool
│   ├── engine/         # EMR analysis engine
│   ├── importers/      # Data import module
│   ├── llm/            # LLM service wrapper
│   ├── prompts/        # Prompt templates
│   ├── reports/        # Report generation
│   ├── session/        # Session management
│   ├── utils/          # Utility functions
│   ├── web/            # Web server
│   └── websocket/      # WebSocket handling
├── templates/          # EJS templates
├── public/             # Static assets
├── data/               # Data directory
├── tests/              # Test files
└── package.json
```

## Usage Examples

### Web Mode (Real-time Interaction)

After starting the web service, visit http://localhost:3000:

1. Enter EMR content in the left text box
2. Click "Start Analysis" or use `Ctrl+Enter`
3. View real-time analysis results on the right (streaming output)
4. View credibility score, issue list, and rectification suggestions
5. Support export to HTML/Markdown/JSON format

### CLI Mode (Single EMR Analysis)

```bash
# Pass EMR text directly
npm run cli -- analyze "Male patient, 65 years old, admitted for chest pain for 2 hours..."

# Read EMR from file
npm run cli -- analyze -f ./data/sample-input/sample-notes.txt

# Specify output format (default markdown)
npm run cli -- analyze "EMR text" -o json
npm run cli -- analyze "EMR text" -o text

# Specify LLM model
npm run cli -- analyze "EMR text" --model gpt-4

# View help
npm run cli -- --help
```

### CLI Mode (Batch Analysis)

```bash
# Batch analyze JSON file
npm run cli -- batch -f ./data/batch-input/batch-sample.json

# Batch analyze CSV file
npm run cli -- batch -f ./data/batch-input/batch-sample.csv

# Specify output directory
npm run cli -- batch -f ./data/batch-input/batch-sample.json -o ./output/

# Output format
npm run cli -- batch -f ./data/batch-input/batch-sample.json -o json
npm run cli -- batch -f ./data/batch-input/batch-sample.json -o markdown

# Show progress bar
npm run cli -- batch -f ./data/batch-input/batch-sample.json --progress
```

### API Interface

```bash
# Create session
curl -X POST http://localhost:3000/api/sessions

# Get session status
curl http://localhost:3000/api/sessions/{sessionId}

# Health check
curl http://localhost:3000/health

# Cache statistics
curl http://localhost:3000/cache-stats
```

## Input Format

### Plain Text (one EMR per line)

```txt
Male patient, 65 years old, admitted for chest pain for 2 hours...
Female patient, 42 years old, admitted for fever and cough for 3 days...
```

### CSV Format (single column)

```csv
content
Male patient, 65 years old, admitted for chest pain for 2 hours...
Female patient, 42 years old, admitted for fever and cough for 3 days...
```

### CSV Format (multiple columns)

```csv
id,content,patientName,admissionDate,department
EMR001,Male patient Zhou Ba, 52 years old...,Zhou Ba,2024-02-01,Neurology
EMR002,Female patient Wu Jiu, 35 years old...,Wu Jiu,2024-02-03,Emergency Medicine
```

### JSON Format (array)

```json
{
  "notes": [
    {
      "id": "EMR001",
      "content": "Patient Zhang San, male, 45 years old, admitted for recurrent upper abdominal pain with acid reflux for more than 1 month..."
    },
    {
      "id": "EMR002",
      "content": "Patient Li Si, female, 62 years old, admitted for chest tightness and palpitations for 3 days..."
    }
  ]
}
```

### JSON Format (batch with metadata)

```json
{
  "notes": [
    {
      "id": "BATCH001",
      "content": "Patient Wang Jia, male, 50 years old, for recurrent chest tightness...",
      "patientName": "Wang Jia",
      "admissionDate": "2024-02-10",
      "department": "Cardiovascular Medicine"
    }
  ],
  "metadata": {
    "hospital": "Example Hospital",
    "exportDate": "2024-02-25"
  }
}
```

## Output Format

### JSON Full Report

```json
{
  "sessionId": "uuid-xxx",
  "score": 85,
  "level": "Good",
  "levelColor": "#52c41a",
  "dimensions": {
    "consistency": 90,
    "completeness": 80,
    "temporalLogic": 85,
    "contradictions": 0
  },
  "issues": [
    {
      "type": "completeness",
      "severity": "warning",
      "position": "History of Present Illness",
      "message": "Missing past medical history description",
      "suggestion": "Recommended: Supplement with 10-year history of hypertension, regularly taking medication"
    },
    {
      "type": "consistency",
      "severity": "info",
      "position": "Diagnosis",
      "message": "Diagnosis is consistent with examination results"
    }
  ],
  "suggestions": [
    "Recommended to supplement past medical history: 10-year history of hypertension, regularly taking medication",
    "Recommended to complete ECG examination"
  ],
  "summary": "Overall EMR quality is good, main deficiency is past medical history description",
  "analyzedAt": "2024-03-29T10:30:00Z"
}
```

### Markdown Report

```markdown
# EMR Self-Review Credibility Report

## Basic Information
- **Score**: 85/100 (Good)
- **Analysis Time**: 2024-03-29 10:30:00

## Dimension Scores
| Dimension | Score |
|-----------|-------|
| Consistency | 90 |
| Completeness | 80 |
| Temporal Logic | 85 |
| Contradiction Detection | 0 deductions |

## Issues Found

### ⚠️ Completeness Issues
- **Position**: History of Present Illness
- **Issue**: Missing past medical history description
- **Suggestion**: Recommend supplementing with 10-year history of hypertension, regularly taking medication

## Rectification Suggestions
1. Supplement past medical history: 10-year history of hypertension, regularly taking medication
2. Recommend completing ECG examination

---
*Automatically generated by EMR Self-Review Chat*
```

### Streaming Output (WebSocket)

After WebSocket connection, the server sends analysis results progressively:

```json
{"type": "start"}
{"type": "score", "data": {"score": 85, "level": "Good"}}
{"type": "issue", "data": {"type": "completeness", "message": "Missing past medical history description"}}
{"type": "suggestion", "data": "Recommend supplementing past medical history..."}}
{"type": "done"}
```

## Sample Data

The project provides desensitized sample data in the `data/` directory:

```
data/
├── sample-input/          # Single EMR samples
│   ├── sample-notes.json  # JSON format (5 entries)
│   ├── sample-notes.csv   # CSV format (5 entries)
│   └── sample-notes.txt   # Plain text format (5 entries)
└── batch-input/           # Batch analysis samples
    ├── batch-sample.json  # Batch JSON (5 entries)
    ├── batch-sample.csv   # Batch CSV (5 entries)
    └── batch-sample.txt   # Batch plain text (5 entries)
```

Test using sample data:

```bash
# Single EMR test
npm run cli -- analyze -f ./data/sample-input/sample-notes.json

# Batch test
npm run cli -- batch -f ./data/batch-input/batch-sample.json -o markdown
```

## Development

```bash
# Run tests
npm test

# Lint code
npm run lint

# Compile TypeScript
npm run build
```

## Docker Deployment

### Prerequisites

- Docker >= 20.10
- Docker Compose >= 2.0 (optional, for orchestration)

### Quick Start

1. **Clone project and enter directory**

```bash
git clone <repository-url>
cd emr-self-review-chat
```

2. **Configure environment variables**

```bash
cp .env.example .env
# Edit .env file, add your OpenAI API Key
```

3. **Build and start containers**

```bash
# Start web service only
docker-compose up -d

# Or use Docker build + run
docker build -t emr-self-review-chat .
docker run -d -p 3000:3000 --env-file .env emr-self-review-chat
```

4. **Access service**

- Web interface: http://localhost:3000
- Health check: http://localhost:3000/health
- API documentation: http://localhost:3000

### Docker Compose Commands

```bash
# Start service (background)
docker-compose up -d

# View logs
docker-compose logs -f

# Stop service
docker-compose down

# Rebuild image
docker-compose up -d --build

# Full cleanup (including volumes)
docker-compose down -v
```

### Run CLI with Docker

```bash
# Single EMR analysis
docker-compose run --rm emr-review-cli cli analyze "Male patient, 65 years old, admitted for chest pain for 2 hours..."

# Batch analysis
docker-compose run --rm emr-review-cli cli batch /app/data/batch-input/batch-sample.json

# Interactive CLI mode
docker-compose run --rm -it emr-review-cli cli analyze -i /app/data/sample-input/sample-notes.txt
```

### Optional: Enable Redis (for session scaling)

Redis is disabled by default. To enable Redis support:

1. Set `REDIS_ENABLED=true` in `.env`
2. Start services with Redis:

```bash
docker-compose --profile with-redis up -d
```

### Custom Configuration

Configure via environment variables or `.env` file:

| Environment Variable | Default | Description |
|---------|--------|------|
| `OPENAI_API_KEY` | - | **Required** OpenAI API Key |
| `OPENAI_BASE_URL` | https://api.openai.com/v1 | OpenAI API address |
| `LLM_MODEL` | gpt-3.5-turbo | LLM model |
| `LLM_TEMPERATURE` | 0.7 | LLM temperature parameter |
| `LLM_MAX_TOKENS` | 2000 | Max token count |
| `PORT` | 3000 | Service port |
| `APP_PORT` | 3000 | Host mapping port |
| `REDIS_ENABLED` | false | Enable Redis |
| `REDIS_HOST` | redis | Redis host address |
| `REDIS_PORT` | 6379 | Redis port |

### Data Persistence

Docker Compose automatically creates the following volumes:

- `emr-data` - Application data (cache, etc.)
- `emr-logs` - Log files
- `redis-data` - Redis data (when enabled)

### Clean Up Docker Resources

```bash
# Delete all containers, images, and networks
docker-compose down -v --rmi all

# Clean up unused Docker resources
docker system prune -a
```

### Troubleshooting

**Container fails to start**

```bash
# View detailed logs
docker-compose logs emr-review

# Check container status
docker ps -a
```

**Port conflict**

If port 3000 is already in use, modify `APP_PORT` in `.env`:

```env
APP_PORT=3001
```

**Insufficient memory**

Node.js default memory limit is 512MB. To adjust, modify `NODE_OPTIONS` in `Dockerfile`.

## FAQ

### General Questions

**Q: Do I need to configure an OpenAI API Key?**
A: Yes, this project requires a valid OpenAI API Key to work properly. Configure `OPENAI_API_KEY` in the `.env` file.

**Q: Which LLM models are supported?**
A: All OpenAI API compatible models are supported. The default is `gpt-3.5-turbo`. You can configure other models like `gpt-4` via `LLM_MODEL` in `.env`.

**Q: Will EMR data be saved?**
A: By default, EMR data is stored only in memory sessions and is automatically cleared after session ends (30 minutes of inactivity). Optional file cache can be enabled to store analysis results.

**Q: How to handle sensitive EMR data?**
A: The system has built-in basic desensitization that automatically replaces names with `[Patient X]`, desensitizes phone numbers and ID numbers. For highly sensitive data, Docker offline deployment is recommended.

### Usage Questions

**Q: Web interface loads slowly or is unresponsive?**
A: 1) Check LLM API response speed; 2) Refresh page to reconnect; 3) Clear browser cache; 4) Check network connection.

**Q: CLI batch analysis fails?**
A: 1) Confirm input file format is correct (JSON/CSV/TXT); 2) Check if file path is correct; 3) View error message for details.

**Q: WebSocket connection fails?**
A: 1) Confirm service is running; 2) Check if port is occupied; 3) Confirm firewall is not blocking connection; 4) Try refreshing the page to reconnect.

**Q: Analysis results are inaccurate?**
A: 1) Appropriately lower `LLM_TEMPERATURE` parameter (recommended 0.3-0.5); 2) Provide more complete EMR context; 3) Check if EMR contains ambiguous words or special symbols.

### Performance Questions

**Q: Memory usage is too high?**
A: 1) Use `npm run start:light` to start (256MB limit); 2) Clear expired sessions; 3) Limit concurrent batch analysis count.

**Q: How to improve analysis speed?**
A: 1) Use shorter EMR text; 2) Enable cache to avoid duplicate analysis; 3) Use `gpt-3.5-turbo` instead of `gpt-4`.

## Troubleshooting

### Service Fails to Start

**Issue**: Running `npm run dev` throws an error

**Solution**:
1. Confirm Node.js version >= 18.0.0: `node -v`
2. Confirm dependencies are installed: `npm install`
3. Check port occupancy: `lsof -i :3000` (Mac) or `netstat -ano | findstr :3000` (Windows)
4. View detailed error information:

```bash
npm run dev --verbose
```

### Invalid API Key

**Issue**: Prompt "Invalid API key" or authentication failure

**Solution**:
1. Confirm API Key in `.env` is correct (no extra spaces)
2. Confirm API Key has balance
3. Confirm the API Key matches the configured base URL
4. Test if API Key is valid:

```bash
curl -H "Authorization: Bearer YOUR_API_KEY" https://api.openai.com/v1/models
```

### WebSocket Connection Issues

**Issue**: Page cannot establish WebSocket connection

**Solution**:
1. Confirm server is running
2. Check browser console for error messages
3. Confirm proxy server is not intercepting WebSocket upgrade requests
4. Try accessing in Incognito/Private mode

### Cache Related Issues

**Issue**: Analysis results don't match expectations or show cache hit but content differs

**Solution**:
1. Clear cache directory: `rm -rf data/cache/`
2. Restart service
3. If using file cache, check cache directory write permissions

### Docker Related Issues

**Issue**: Docker container fails to start

**Solution**:
1. Confirm Docker daemon is running: `docker ps`
2. View container logs: `docker-compose logs emr-review`
3. Check port occupancy: modify `APP_PORT` in `.env`
4. Clean and rebuild:

```bash
docker-compose down -v
docker-compose build --no-cache
docker-compose up -d
```

## License

MIT

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
