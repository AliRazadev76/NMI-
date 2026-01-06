require('dotenv').config();
const express = require('express');
const cors = require('cors');
const axios = require('axios');
const qs = require('querystring');

const app = express();

/* ===== Middleware ===== */
app.use(cors({ origin: process.env.FRONTEND_URL }));
app.use(express.json());

/* ===== Health Check ===== */
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', mode: 'LIVE' });
});

/* ===== LIVE PAYMENT ENDPOINT ===== */
app.post('/api/process-payment', async (req, res) => {
    try {
        console.log('💳 LIVE payment request:', req.body);

        const {
            cardNumber,
            expiryDate, // MM/YY
            cvv,
            amount,
            firstName,
            lastName,
            email,
            address,
            city,
            state,
            zip,
            country
        } = req.body;

        if (!cardNumber || !expiryDate || !cvv || !amount) {
            return res.status(400).json({
                success: false,
                error: 'Missing card details'
            });
        }

        // MM/YY → MMYY (NMI REQUIRED)
        const [month, year] = expiryDate.split('/');
        const ccexp = month + year.slice(-2);

        /* ===== LIVE NMI PAYLOAD ===== */
        const payload = qs.stringify({
            security_key: process.env.NMI_API_KEY,
            type: 'sale',
            amount: Number(amount).toFixed(2),

            ccnumber: cardNumber.replace(/\s/g, ''),
            ccexp: ccexp,
            cvv: cvv,

            first_name: firstName || 'Customer',
            last_name: lastName || 'Name',
            email: email || 'customer@email.com',

            address1: address,
            city: city,
            state: state,
            zip: zip,
            country: country || 'US',

            ipaddress: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
            currency: 'USD'
        });

        console.log('➡️ Sending LIVE request to NMI');

        const response = await axios.post(
            process.env.NMI_API_URL,
            payload,
            { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 15000 }
        );

        console.log('⬅️ Raw NMI Response:', response.data);

        // Parse NMI response
        const data = qs.parse(response.data);

        if (data.response === '1') {
            console.log(`✅ LIVE CHARGED: $${amount}, TXN: ${data.transactionid}`);

            return res.json({
                success: true,
                transaction_id: data.transactionid,
                auth_code: data.authcode,
                message: data.responsetext
            });
        } else {
            console.error('❌ DECLINED:', data.responsetext);

            return res.status(402).json({
                success: false,
                reason: data.responsetext,
                response_code: data.response_code
            });
        }

    } catch (err) {
        console.error('🚨 NMI LIVE ERROR:', err.response?.data || err.message);
        res.status(500).json({
            success: false,
            error: 'Live payment failed'
        });
    }
});

/* ===== Start Server ===== */
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🔥 LIVE NMI SERVER RUNNING on port ${PORT}`);
});
