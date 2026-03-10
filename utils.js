const path = require('path');
const appConfig = require('./config');
const customersInfo = require('./customers');
const RcsUtils = require('./rcs_utils');
const WEBHOOK = appConfig.data.SERVER;
const DEFAULT_FLOW = appConfig.data.DEFAULT_FLOW;
const PHONE_FLOW_MAP = Array.isArray(appConfig.data.PHONE_FLOW_MAP) ? appConfig.data.PHONE_FLOW_MAP : [];
const DEFAULT_SHIPPING = appConfig.data.DEFAULT_SHIPPING || {};
const DEFAULT_CURRENCY_SYMBOL = appConfig.data.DEFAULT_CURRENCY_SYMBOL || '£';
const DEFAULT_STORE_RESPONSE = appConfig.data.DEFAULT_STORE_RESPONSE || {};
const DEFAULT_STORE_BUTTONS = Array.isArray(appConfig.data.DEFAULT_STORE_BUTTONS)
    ? appConfig.data.DEFAULT_STORE_BUTTONS
    : [
        { text: 'Get Directions', postbackData: 'get_directions' },
        { text: 'Call Store', postbackData: 'call_store' },
        { text: 'Main Menu', postbackData: 'menu' }
    ];
const flowConfigCache = {};

// In-memory data store organized by phone number
const userData = {};
function formatMoney(amount) {
    return Number(amount).toFixed(2);
}

/**
 * Get user data for a specific phone number
 */
function getUserData(phone) {
    if (!userData[phone]) {
        userData[phone] = {};
    }
    return userData[phone];
}

/**
 * Set data for a user on a specific attribute
 */
function setUserData(phone, attribute, value) {
    if (!userData[phone]) {
        userData[phone] = {};
    }
    userData[phone][attribute] = value;
}

/**
 * Add item to user's array attribute (e.g., cart)
 */
function addToUserArray(phone, attribute, item) {
    if (!userData[phone]) {
        userData[phone] = {};
    }
    if (!userData[phone][attribute]) {
        userData[phone][attribute] = [];
    }
    
    // Check if item with same id already exists
    const existingIndex = userData[phone][attribute].findIndex(
        existing => existing.id === item.id
    );
    
    if (existingIndex !== -1) {
        // Update amount if item exists
        userData[phone][attribute][existingIndex].amount = 
            (userData[phone][attribute][existingIndex].amount || 1) + 1;
    } else {
        // Add new item with amount: 1
        userData[phone][attribute].push({ ...item, amount: 1 });
    }
}

/**
 * Clear user data for a specific attribute
 */
function clearUserData(phone, attribute) {
    if (userData[phone] && userData[phone][attribute]) {
        delete userData[phone][attribute];
    }
}

/**
 * Get all data (for debugging)
 */
function getAllData() {
    return userData;
}

function normalizePhone(phone) {
    return String(phone || '').trim();
}

function resolveModulePath(filePath) {
    if (!filePath) return null;
    return path.isAbsolute(filePath) ? filePath : path.resolve(__dirname, filePath);
}

function loadFlowConfig(flowFile) {
    const filePath = resolveModulePath(flowFile);
    if (!filePath) return null;
    if (!flowConfigCache[filePath]) {
        try {
            flowConfigCache[filePath] = require(filePath);
        } catch (ex) {
            console.log(`Error loading flow file "${flowFile}":`, ex.message);
            return null;
        }
    }
    return flowConfigCache[filePath];
}

function getCustomers() {
    return Array.isArray(customersInfo.customers) ? customersInfo.customers : [];
}

function findCustomerByPhone(phone) {
    const normalizedPhone = normalizePhone(phone);
    if (!normalizedPhone) return null;
    return getCustomers().find((customer) =>
        Array.isArray(customer.phones) &&
        customer.phones.some((value) => normalizePhone(value) === normalizedPhone)
    ) || null;
}

function findFlowFileByPhone(phone) {
    const normalizedPhone = normalizePhone(phone);
    const mapped = PHONE_FLOW_MAP.find((item) => normalizePhone(item.phone) === normalizedPhone);
    return mapped ? (mapped.flowFile || mapped.file) : null;
}

function findCustomerByFlowFile(flowFile) {
    const targetPath = resolveModulePath(flowFile);
    if (!targetPath) return null;
    return getCustomers().find((customer) => resolveModulePath(customer.flowFile) === targetPath) || null;
}

function getRuntimeContext(phone) {
    const customerByPhone = findCustomerByPhone(phone);
    const flowFile = customerByPhone?.flowFile || findFlowFileByPhone(phone) || DEFAULT_FLOW;
    const flowConfig = loadFlowConfig(flowFile) || loadFlowConfig(DEFAULT_FLOW);
    const customer = customerByPhone || findCustomerByFlowFile(flowFile);
    const shippingThreshold = Number(customer?.commerce?.shippingThreshold ?? DEFAULT_SHIPPING.threshold ?? 75);
    const shippingFee = Number(customer?.commerce?.shippingFee ?? DEFAULT_SHIPPING.fee ?? 4.99);
    const currencySymbol = customer?.commerce?.currencySymbol || DEFAULT_CURRENCY_SYMBOL;
    const stores = customer?.stores || DEFAULT_STORE_RESPONSE;
    return {
        customer,
        flowFile,
        flowConfig,
        shippingThreshold,
        shippingFee,
        currencySymbol,
        stores
    };
}

function buildStoreMessage(storesConfig) {
    if (storesConfig.message) return storesConfig.message;
    if (!storesConfig.title || !Array.isArray(storesConfig.locations) || !storesConfig.locations.length) {
        return 'No nearby stores configured right now.';
    }
    const storeLines = storesConfig.locations.map((store) => {
        const lines = [];
        if (store.name) lines.push(store.name);
        if (store.address) lines.push(`📍 ${store.address}`);
        if (store.hours) lines.push(`🕒 ${store.hours}`);
        if (store.phone) lines.push(`📞 ${store.phone}`);
        if (store.distance) lines.push(`🚶 ${store.distance}`);
        return lines.join('\n');
    });
    return `${storesConfig.title}\n\n${storeLines.join('\n\n')}`;
}

function buildStoreButtons(storesConfig) {
    const buttons = Array.isArray(storesConfig.buttons) && storesConfig.buttons.length
        ? storesConfig.buttons
        : DEFAULT_STORE_BUTTONS;
    return buttons
        .filter((button) => button && (button.reply || (button.text && button.postbackData)))
        .map((button) => {
            if (button.reply) return button;
            return {
                reply: {
                    text: button.text,
                    postbackData: button.postbackData
                }
            };
        });
}

function parseInbound(data) {
    try {
        if (data.status) {
            return null;
        }
        const phone = data.from;
        const message_type = data.message_type || null;
        const text = data.text || null;
        let imageUrl = null;
        let replyId = null;
        let replyTitle = null;
        let location = null;
        
        if (message_type === 'image') {
            imageUrl = data.image.url;
        }
        if (message_type === 'location') {
            location = data.location;
        }
        if (data.reply) {
            replyId = data.reply.id;
            replyTitle = data.reply.title;
        }
        
        // If all relevant fields are null, return null
        if (!text && !imageUrl && !location && !replyId && !replyTitle) {
            return null;
        }
        
        return {
            to: data.to,
            phone,
            message_type,
            text,
            imageUrl,
            location,
            replyId,
            replyTitle
        };
    } catch (ex) {
        console.log('Parse error:', ex.message);
        return null;
    }
}

function findMatchingAction(inbound) {
    const runtime = getRuntimeContext(inbound.phone);
    const flowConfig = runtime.flowConfig;
    if (!flowConfig) {
        return null;
    }

    // Check if user shared location or map URL
    if (inbound.location) {
        return {
            action: 'show_nearby_stores',
            payload: {
                location: inbound.location
            }
        };
    }
    
    // Check if user shared a maps URL
    if (inbound.text && inbound.text.trim().startsWith('https://')) {
        return {
            action: 'show_nearby_stores_url',
            payload: {
                url: inbound.text.trim()
            }
        };
    }
    
    // Check if user is in a payment flow
    const currentUserData = getUserData(inbound.phone);
    if (currentUserData.payment_step && inbound.text) {
        // Route to next payment step based on current step
        const paymentMethod = currentUserData.payment_method;
        const currentStep = currentUserData.payment_step;

        if (currentStep === 'discount_code') {
            const code = inbound.text.trim().toLowerCase();
            const selectedCustomer = runtime.customer;
            if (selectedCustomer && selectedCustomer.discount) {
                if (code === selectedCustomer.discount.code) {
                    setUserData(inbound.phone, 'discount_percent', selectedCustomer.discount.percent);
                    setUserData(inbound.phone, 'discount_code', selectedCustomer.discount.code.toLocaleUpperCase());
                } else {
                    setUserData(inbound.phone, 'discount_percent', 0);
                    setUserData(inbound.phone, 'discount_code', null);
                }
            } else {
                setUserData(inbound.phone, 'discount_percent', 0);
                setUserData(inbound.phone, 'discount_code', null);
            }
            return flowConfig.pay_demo;
        }
        
        // Credit card flow
        if (paymentMethod === 'credit_card') {
            if (currentStep === 'card_number') return flowConfig.pay_credit_name;
            if (currentStep === 'card_name') return flowConfig.pay_credit_cvv;
            if (currentStep === 'cvv') return flowConfig.pay_credit_expiry;
            if (currentStep === 'expiry') return flowConfig.pay_credit;
        }
        
        // PayPal flow
        if (paymentMethod === 'paypal') {
            if (currentStep === 'email') return flowConfig.pay_paypal_password;
            if (currentStep === 'password') return flowConfig.pay_paypal;
        }
        
        // Apple Pay flow
        if (paymentMethod === 'apple_pay') {
            if (currentStep === 'apple_id') return flowConfig.pay_apple_confirm;
        }
        
        // Google Pay flow
        if (paymentMethod === 'google_pay') {
            if (currentStep === 'google_email') return flowConfig.pay_google_pin;
            if (currentStep === 'pin') return flowConfig.pay_google;
        }
    }
    
    // Check for reply button actions first (postbackData)
    if (inbound.replyId) {
        const action = flowConfig[inbound.replyId];
        if (action) return action;
    }

    // Check for text-based keywords
    if (inbound.text) {
        const lowerText = inbound.text.toLowerCase().trim();
        
        // First, check if text matches any config key directly
        if (flowConfig[lowerText]) {
            return flowConfig[lowerText];
        }
        
        // Then check keywords
        for (const [key, actionConfig] of Object.entries(flowConfig)) {
            if (actionConfig.keywords) {
                const matches = actionConfig.keywords.some(keyword => 
                    lowerText.includes(keyword.toLowerCase())
                );
                if (matches) return actionConfig;
            }
        }
    }

    // Return default action if configured
    return flowConfig.default || null;
}

function handleAction(inbound, actionConfig, res) {
    const { action, payload, metadata } = actionConfig;
    const runtime = getRuntimeContext(inbound.phone);

    // Process metadata if present
    if (metadata) {
        // Handle different metadata types
        if (metadata.data && Array.isArray(metadata.data)) {
            // Initialize data attributes (e.g., ['cart'])
            metadata.data.forEach(attr => {
                const currentData = getUserData(inbound.phone);
                if (!currentData[attr]) {
                    setUserData(inbound.phone, attr, []);
                }
            });
        }
        
        // Handle item data (e.g., add to cart)
        if (metadata.item) {
            const targetArray = metadata.target || 'cart'; // default to 'cart'
            addToUserArray(inbound.phone, targetArray, metadata.item);
            console.log(`Added item to ${inbound.phone}'s ${targetArray}:`, metadata.item);
            console.log(`Current ${targetArray}:`, getUserData(inbound.phone)[targetArray]);
        }
        
        // Handle clear data
        if (metadata.clear) {
            clearUserData(inbound.phone, metadata.clear);
            console.log(`Cleared ${metadata.clear} for ${inbound.phone}`);
        }
        
        // Handle set data
        if (metadata.set) {
            Object.keys(metadata.set).forEach(key => {
                setUserData(inbound.phone, key, metadata.set[key]);
            });
            console.log(`Set data for ${inbound.phone}:`, metadata.set);
        }
    }

    // Add discount confirmation on the demo message when a valid code was applied
    if (action === 'buttons' && payload && payload.message && metadata && metadata.demo) {
        const currentUserData = getUserData(inbound.phone);
        if (currentUserData.discount_percent > 0 && currentUserData.cart && currentUserData.cart.length > 0) {
            const subtotal = currentUserData.cart.reduce((sum, item) => sum + (item.unit * item.amount), 0);
            const savings = subtotal * (currentUserData.discount_percent / 100);
            const discountCurrency = currentUserData.cart[0].currency || runtime.currencySymbol;
            payload.message = `✅ Code applied: ${currentUserData.discount_percent}% off. You saved ${discountCurrency}${formatMoney(savings)}.\n\n${payload.message}`;
        }
    }

    switch (action) {
        case 'text':
            RcsUtils.sendRCSText(inbound.phone, payload.message, WEBHOOK, (result) => {
                res.status(200).json({ success: result.success });
            });
            break;

        case 'buttons':
            RcsUtils.sendRCSButtons(
                inbound.phone, 
                payload.message, 
                payload.buttons, 
                WEBHOOK, 
                (result) => {
                    res.status(200).json({ success: result.success });
                }
            );
            break;

        case 'view_cart_dynamic':
            const userData = getUserData(inbound.phone);
            const cart = userData.cart || [];
            
            if (cart.length === 0) {
                // Cart is empty
                RcsUtils.sendRCSButtons(
                    inbound.phone,
                    payload.empty_message,
                    [
                        {
                            reply: {
                                text: "Start Shopping",
                                postbackData: "shop_now"
                            }
                        },
                        {
                            reply: {
                                text: "Main Menu",
                                postbackData: "menu"
                            }
                        }
                    ],
                    WEBHOOK,
                    (result) => {
                        res.status(200).json({ success: result.success });
                    }
                );
            } else {
                // Build cart summary
                let cartMessage = "🛒 Your Cart:\n\n";
                let subtotal = 0;
                
                cart.forEach((item, index) => {
                    const itemTotal = item.unit * item.amount;
                    subtotal += itemTotal;
                    cartMessage += `${index + 1}. ${item.title}\n`;
                    cartMessage += `   ${item.currency}${item.unit} x ${item.amount} = ${item.currency}${itemTotal}\n\n`;
                });
                const discountPercent = userData.discount_percent || 0;
                const discountCode = userData.discount_code || null;
                const discountAmount = subtotal * (discountPercent / 100);
                const discountedSubtotal = subtotal - discountAmount;
                const shippingThreshold = runtime.shippingThreshold;
                const shippingFee = runtime.shippingFee;
                const isFreeShipping = subtotal >= shippingThreshold;
                const shipping = isFreeShipping ? 0 : shippingFee;
                const total = discountedSubtotal + shipping;
                
                cartMessage += `━━━━━━━━━━━━━━━━━━━━\n`;
                cartMessage += `Subtotal: ${cart[0].currency}${formatMoney(subtotal)}\n`;
                if (discountPercent > 0 && discountCode) {
                    cartMessage += `Discount (${discountCode} -${discountPercent}%): -${cart[0].currency}${formatMoney(discountAmount)}\n`;
                }
                cartMessage += isFreeShipping
                    ? `Shipping: Free (over ${cart[0].currency}${shippingThreshold})\n`
                    : `Shipping: ${cart[0].currency}${formatMoney(shippingFee)}\n`;
                cartMessage += `Total: ${cart[0].currency}${formatMoney(total)}`;
                
                RcsUtils.sendRCSButtons(
                    inbound.phone,
                    cartMessage,
                    payload.buttons,
                    WEBHOOK,
                    (result) => {
                        res.status(200).json({ success: result.success });
                    }
                );
            }
            break;

        case 'checkout_dynamic':
            const checkoutUserData = getUserData(inbound.phone);
            const checkoutCart = checkoutUserData.cart || [];
            
            if (checkoutCart.length === 0) {
                // Cart is empty
                RcsUtils.sendRCSButtons(
                    inbound.phone,
                    payload.empty_cart_message,
                    [
                        {
                            reply: {
                                text: "Start Shopping",
                                postbackData: "shop_now"
                            }
                        }
                    ],
                    WEBHOOK,
                    (result) => {
                        res.status(200).json({ success: result.success });
                    }
                );
            } else {
                // Build checkout summary
                let checkoutMessage = "🛒 Order Summary:\n\n";
                let subtotal = 0;
                
                checkoutCart.forEach((item, index) => {
                    const itemTotal = item.unit * item.amount;
                    subtotal += itemTotal;
                    checkoutMessage += `${index + 1}. ${item.title}\n`;
                    checkoutMessage += `   ${item.currency}${item.unit} x ${item.amount} = ${item.currency}${itemTotal}\n\n`;
                });
                const discountPercent = checkoutUserData.discount_percent || 0;
                const discountCode = checkoutUserData.discount_code || null;
                const discountAmount = subtotal * (discountPercent / 100);
                const discountedSubtotal = subtotal - discountAmount;
                const shippingThreshold = runtime.shippingThreshold;
                const shippingFee = runtime.shippingFee;
                const isFreeShipping = subtotal >= shippingThreshold;
                const shipping = isFreeShipping ? 0 : shippingFee;
                const total = discountedSubtotal + shipping;
                
                checkoutMessage += `━━━━━━━━━━━━━━━━━━━━\n`;
                checkoutMessage += `Subtotal: ${checkoutCart[0].currency}${formatMoney(subtotal)}\n`;
                if (discountPercent > 0 && discountCode) {
                    checkoutMessage += `Discount (${discountCode} -${discountPercent}%): -${checkoutCart[0].currency}${formatMoney(discountAmount)}\n`;
                }
                checkoutMessage += isFreeShipping
                    ? `Shipping: Free (over ${checkoutCart[0].currency}${shippingThreshold})\n`
                    : `Shipping: ${checkoutCart[0].currency}${formatMoney(shippingFee)}\n`;
                checkoutMessage += `Total: ${checkoutCart[0].currency}${formatMoney(total)}\n\n`;
                checkoutMessage += `Choose your payment method:`;
                
                RcsUtils.sendRCSButtons(
                    inbound.phone,
                    checkoutMessage,
                    payload.buttons,
                    WEBHOOK,
                    (result) => {
                        res.status(200).json({ success: result.success });
                    }
                );
            }
            break;

        case 'order_status_dynamic':
            const orderUserData = getUserData(inbound.phone);
            const hasCompletedOrder = orderUserData.last_order === 'completed';
            
            if (!hasCompletedOrder) {
                // No active orders
                RcsUtils.sendRCSButtons(
                    inbound.phone,
                    payload.no_order_message,
                    payload.buttons,
                    WEBHOOK,
                    (result) => {
                        res.status(200).json({ success: result.success });
                    }
                );
            } else {
                // Generate random order number
                const orderNumber = Math.floor(100000 + Math.random() * 900000);
                setUserData(inbound.phone, 'order_number', orderNumber);
                
                const orderMessage = `📦 Order Status\n\nAccording to our records, your active order is #${orderNumber}\n\nTap below to view tracking details.`;
                
                RcsUtils.sendRCSButtons(
                    inbound.phone,
                    orderMessage,
                    [
                        {
                            reply: {
                                text: "📍 Track Order",
                                postbackData: "track_order_details"
                            }
                        },
                        {
                            reply: {
                                text: "Shop Again",
                                postbackData: "shop_now"
                            }
                        },
                        {
                            reply: {
                                text: "Main Menu",
                                postbackData: "menu"
                            }
                        }
                    ],
                    WEBHOOK,
                    (result) => {
                        res.status(200).json({ success: result.success });
                    }
                );
            }
            break;

        case 'show_nearby_stores':
        case 'show_nearby_stores_url':
            const storesMessage = buildStoreMessage(runtime.stores);
            const storeButtons = buildStoreButtons(runtime.stores);
            
            RcsUtils.sendRCSButtons(
                inbound.phone,
                storesMessage,
                storeButtons,
                WEBHOOK,
                (result) => {
                    res.status(200).json({ success: result.success });
                }
            );
            break;

        case 'card':
            RcsUtils.sendRCSCard(inbound.phone, payload.card, WEBHOOK, (result) => {
                res.status(200).json({ success: result.success });
            });
            break;

        case 'carousel':
            RcsUtils.sendRCSCarousel(inbound.phone, payload.cards, WEBHOOK, (result) => {
                res.status(200).json({ success: result.success });
            });
            break;

        case 'video':
            RcsUtils.sendRCSVideo(inbound.phone, payload.videoUrl, WEBHOOK, (result) => {
                res.status(200).json({ success: result.success });
            });
            break;

        case 'location_request':
            RcsUtils.sendLocationShareRequest(inbound.phone, payload.message, WEBHOOK, (result) => {
                res.status(200).json({ success: result.success });
            });
            break;

        case 'track_order_dynamic':
            const trackUserData = getUserData(inbound.phone);
            const orderNum = trackUserData.order_number || '000000';
            const trackingMessage = payload.message_template.replace('{{order_number}}', orderNum);
            
            RcsUtils.sendRCSText(inbound.phone, trackingMessage, WEBHOOK, (result) => {
                res.status(200).json({ success: result.success });
            });
            break;

        default:
            res.status(200).json({ success: false, message: 'Unknown action' });
    }
}

module.exports = {
    parseInbound,
    findMatchingAction,
    handleAction,
    getUserData,
    setUserData,
    addToUserArray,
    clearUserData,
    getAllData
}
