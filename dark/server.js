require('dotenv').config();
const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();

// Middleware
app.use(cors({
    origin: process.env.FRONTEND_URL
}));
app.use(express.json());

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK' });
});

// Payment Endpoint
app.post('/api/process-payment', async (req, res) => {
    try {
        const { cardNumber, expiryDate, cvv, amount } = req.body;

        if (!cardNumber || !expiryDate || !cvv || !amount) {
            return res.status(400).json({ success: false, error: 'Missing required fields' });
        }

        // Format expiry MM/YY -> MMYYYY
        const [month, year] = expiryDate.split('/');
        const formattedExpiry = month + (year.length === 2 ? '20' + year : year);

        const payload = {
            security_key: process.env.NMI_API_KEY,
            type: 'sale',
            amount: parseFloat(amount).toFixed(2),
            ccnumber: cardNumber.replace(/\s/g, ''),
            ccexp: formattedExpiry,
            cvv: cvv
        };

        const response = await axios.post(process.env.NMI_API_URL, payload, {
            headers: { 'Content-Type': 'application/json' }
        });

        res.json({
            success: response.data.response === '1',
            data: response.data
        });

    } catch (err) {
        console.error('NM1 Payment Error:', err.response?.data || err.message);
        res.status(500).json({
            success: false,
            error: err.response?.data?.responsetext || err.message
        });
    }
});

// Start Server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
