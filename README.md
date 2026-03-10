# RCS Webhook Server

Node.js application that listens for RCS webhooks from Vonage and responds based on configuration.

## Setup

1. Install dependencies:
```bash
npm install
```

## Configuration

Edit `config.js` to define your Vonage and RCS information. Comments inside the file.
Edit `customers.js` to define some other information about the current supported customer configuration.

Inside `flow_mwc2026.json` you define your conversation flow. Each entry can have:

- `keywords`: Array of keywords to match from user text
- `action`: Type of response (text, buttons, card, carousel, video, location_request)
- `payload`: Action-specific data

### Action Types

**text**: Send a simple text message
```json
{
  "action": "text",
  "payload": {
    "message": "Your text here"
  }
}
```

**buttons**: Send text with action buttons
```json
{
  "action": "buttons",
  "payload": {
    "message": "Choose an option:",
    "buttons": [
      {
        "reply": {
          "text": "Option 1",
          "postbackData": "option_1"
        }
      }
    ]
  }
}
```

**card**: Send a rich card with image and buttons
```json
{
  "action": "card",
  "payload": {
    "card": {
      "title": "Card Title",
      "description": "Card description",
      "media": {
        "height": "MEDIUM",
        "contentInfo": {
          "fileUrl": "https://example.com/image.jpg",
          "forceRefresh": "false"
        }
      },
      "suggestions": [...]
    }
  }
}
```

**carousel**: Send multiple cards in a carousel
```json
{
  "action": "carousel",
  "payload": {
    "cards": [...]
  }
}
```

**video**: Send a video message
```json
{
  "action": "video",
  "payload": {
    "videoUrl": "https://example.com/video.mp4"
  }
}
```

**location_request**: Request user's location
```json
{
  "action": "location_request",
  "payload": {
    "message": "Please share your location"
  }
}
```

## Helper Functions

Use `rcs_builder.js` to easily create RCS components:

```javascript
const { buildButton, buildCard, buildActionButton, buildCalendarEvent } = require('./rcs_builder');

// Create a simple reply button
const button = buildButton("Click me", "button_id");

// Create a card with image and buttons
const card = buildCard(
  "Title",
  "Description",
  "https://example.com/image.jpg",
  [buildButton("Action", "action_id")]
);

// Create action buttons (location, calendar, dial, url)
const locationBtn = buildActionButton("Share Location", "loc_id", "location");
const calendarBtn = buildActionButton("Add to Calendar", "cal_id", "calendar", {
  startTime: "2024-12-24T08:00:00+02:00",
  endTime: "2024-12-26T20:00:00+02:00",
  title: "Event Title",
  description: "Event description"
});
```

## Webhook Endpoint

POST `/webhook` - Receives RCS messages from Vonage
GET `/health` - Health check endpoint

## How It Works

1. User sends message or clicks button
2. Server parses the incoming webhook
3. Matches message against configuration (postbackData or keywords)
4. Executes the configured action
5. Sends RCS response back to user