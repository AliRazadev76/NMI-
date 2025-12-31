require('dotenv').config();
const express = require('express');
const cors = require('cors');
const axios = require('axios');
const qs = require('querystring');

const app = express();

/* ================= Middleware ================= */
app.use(cors({
    origin: process.env.FRONTEND_URL,
    methods: ['POST', 'GET'],
    allowedHeaders: ['Content-Type']
}));
app.use(express.json());

/* ================= Health Check ================= */
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK' });
});

/* ================= PAYMENT (STEP 3 ONLY) =================
   Frontend se sirf:
   cardNumber, expiryDate (MM/YY), cvv, amount
   ayega aur charge ho jayega
========================================================== */
app.post('/api/process-payment', async (req, res) => {
    try {
        const { cardNumber, expiryDate, cvv, amount } = req.body;

        if (!cardNumber || !expiryDate || !cvv || !amount) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields'
            });
        }

        // MM/YY → MMYYYY
        const [month, year] = expiryDate.split('/');
        const formattedExpiry = month + (year.length === 2 ? '20' + year : year);

        const payload = {
            security_key: process.env.NMI_API_KEY,
            type: 'sale',
            amount: Number(amount).toFixed(2),
            ccnumber: cardNumber.replace(/\s/g, ''),
            ccexp: formattedExpiry,
            cvv: cvv
        };

        const response = await axios.post(
            process.env.NMI_API_URL,
            qs.stringify(payload), // 🔥 MOST IMPORTANT
            {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                timeout: 10000
            }
        );

        // NMI success = response = "1"
        if (response.data.response === '1') {
            return res.json({
                success: true,
                transaction_id: response.data.transactionid,
                message: response.data.responsetext
            });
        } else {
            return res.status(402).json({
                success: false,
                message: response.data.responsetext
            });
        }

    } catch (err) {
        console.error('NMI Payment Error:', err.response?.data || err.message);

        // HTML response guard
        if (typeof err.response?.data === 'string' &&
            err.response.data.includes('<!DOCTYPE')) {
            return res.status(502).json({
                success: false,
                error: 'NMI API URL ya request format ghalat hai'
            });
        }

        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

/* ================= Server ================= */
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`✅ Server running on port ${PORT}`);
});
