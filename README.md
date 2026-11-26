# Distributed Job Queue

A distributed background job processing system built using Node.js, Express, BullMQ, Redis, and PostgreSQL. Jobs are submitted through a REST API, processed asynchronously by workers, and tracked through PostgreSQL.

## Features

- REST API for job submission and status tracking
- Redis-backed queue using BullMQ
- Concurrent background workers
- Automatic retries with exponential backoff
- Job validation and centralized error handling
- PostgreSQL persistence for job metadata and status
- Database query retries for transient failures

## Tech Stack

Node.js · Express · Redis · BullMQ · PostgreSQL

## Architecture

```text
Client
  |
Express REST API
  |
Job Service -----> PostgreSQL
  |
BullMQ Queue
  |
Redis
  |
Worker(s) ------> Job Processing
       |
       +--------> PostgreSQL Status Updates
```

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/jobs` | Submit a job |
| GET | `/api/jobs/:id` | Retrieve job status |

## Example Request

```json
{
  "type": "email",
  "payload": {
    "to": "user@example.com",
    "simulateFailure": false
  }
}
```

Currently, email jobs simulate processing rather than sending real emails.

## Running Locally

**Prerequisites:** Node.js, Redis, PostgreSQL

```bash
git clone <repository-url>
cd distributed_job_queue/backend
npm install
```

Configure your PostgreSQL connection in `backend/.env`, ensure Redis and PostgreSQL are running, then start the API server and worker separately using their configured startup commands.

## Project Structure

```text
distributed_job_queue/
├── backend/
│   ├── src/
│   │   ├── controllers/
│   │   ├── db/
│   │   ├── middleware/
│   │   ├── queues/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── validators/
│   │   └── workers/
│   ├── .env
│   ├── package.json
│   └── package-lock.json
├── .gitignore
└── README.md
```
