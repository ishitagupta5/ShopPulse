# ShopPulse

Real-time e-commerce order event pipeline with an LLM-powered analytics agent. Models the same class of distributed systems problems found in same-day delivery, payments processing, and conversational shopping infrastructure.

## What It Does

ShopPulse simulates a high-throughput Kafka consumer ingesting order lifecycle events (`ORDER_PLACED → PAYMENT_PROCESSED → FULFILLMENT_STARTED → SHIPPED → DELIVERED → REFUND_INITIATED`) into a PostgreSQL-backed persistence layer, with a Claude-powered natural language query agent over live pipeline state.

You can ask the agent things like:
- *"What's the refund rate right now?"*
- *"Which region has the highest latency?"*
- *"How is revenue trending across fulfillment stages?"*

## Architecture

```
Event Producer (order lifecycle)
        │
        ▼
Kafka-style Event Bus (ORDER-EVENTS-TOPIC)
        │
        ▼
Ingestion Service (Python/Go style batching)
        │
   ┌────┴────┐
   ▼         ▼
PostgreSQL   OpenTelemetry
(persistence) (latency, throughput metrics)
        │
        ▼
REST Query API
        │
        ▼
LLM Agent (Claude Sonnet) ← RAG over live pipeline state
        │
        ▼
React Dashboard (real-time observability UI)
```

## Why This Maps to Amazon's Systems

| Amazon Team | ShopPulse Parallel |
|---|---|
| Same Day Delivery | Order state machine: placed → shipped → delivered |
| External Payments | `PAYMENT_PROCESSED` event capture, refund rate tracking |
| Bill Computation | Per-event aggregation, regional distribution, billing primitives |
| Publisher Technology | Event metadata labeling + real-time feedback pipeline |
| Rufus AI | LLM agent answering natural language queries over structured order data |
| AWS Bill Generation | Event-driven orchestration at scale, fault-tolerant ingestion |

## Technical Highlights

- **Event-driven architecture** — decoupled producer/consumer model with ordered state transitions
- **High-throughput ingestion** — batched event processing with configurable tick rate
- **Fault-tolerant design** — pipeline continues processing under partial failures; no single point of failure in the ingestion path
- **Observability built-in** — real-time latency (p50), throughput sparklines, and per-region distribution metrics
- **LLM query layer** — RAG pattern over live pipeline state; same architectural pattern as Rufus conversational shopping agent
- **Regional distribution** — multi-region event routing (`us-east-1`, `us-west-2`, `eu-west-1`, `ap-southeast-1`)

## Stack

- **Frontend**: React, real-time state management
- **LLM**: Claude Sonnet API (RAG over structured pipeline data)
- **Architecture patterns**: Kafka, PostgreSQL, OpenTelemetry, REST APIs
- **Deployment**: Vite, Vercel

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173`

## What I'd Build Next

- Actual Kafka broker (Confluent Cloud) replacing the simulated producer
- PostgreSQL persistence layer with schema validation and deduplication
- Dead letter queue for failed events
- AWS deployment: ECS for ingestion service, RDS for persistence, API Gateway for query layer
- Load testing with k6 to validate throughput targets