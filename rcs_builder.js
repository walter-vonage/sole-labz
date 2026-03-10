/**
 * Helper functions to build RCS components
 */

function buildButton(text, postbackData) {
    return {
        reply: {
            text,
            postbackData
        }
    };
}

function buildCard(title, description, imageUrl, buttons = []) {
    return {
        title,
        description,
        media: {
            height: "MEDIUM",
            contentInfo: {
                fileUrl: imageUrl,
                forceRefresh: "false"
            }
        },
        suggestions: buttons
    };
}

function buildActionButton(text, postbackData, actionType, actionData = {}) {
    const button = {
        action: {
            text,
            postbackData
        }
    };

    switch (actionType) {
        case 'location':
            button.action.shareLocationAction = {};
            break;
        case 'calendar':
            button.action.createCalendarEventAction = actionData;
            button.action.fallbackUrl = actionData.fallbackUrl || "https://www.google.com/calendar";
            break;
        case 'dial':
            button.action.dialAction = { phoneNumber: actionData.phoneNumber };
            break;
        case 'url':
            button.action.openUrlAction = { url: actionData.url };
            break;
    }

    return button;
}

function buildCalendarEvent(title, description, startTime, endTime) {
    return {
        startTime,
        endTime,
        title,
        description
    };
}

module.exports = {
    buildButton,
    buildCard,
    buildActionButton,
    buildCalendarEvent
};