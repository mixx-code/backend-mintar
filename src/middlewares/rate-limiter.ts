import rateLimit from "express-rate-limit";
import { Request, Response, NextFunction } from "express";
import { verifyToken } from "../utils/jwt";

// Middleware autentikasi
function authenticate(req: Request, res: Response, next: NextFunction) {
    const token = req.headers.authorization?.split(" ")[1];

    if (!token) {
        (req as any).isAuthenticated = false;
        return next(); // Lanjut ke rate limiter
    }

    try {
        const decoded = verifyToken(token);
        (req as any).user = decoded; // Simpan di req, bukan res
        (req as any).isAuthenticated = true;
        next();
    } catch (error) {
        (req as any).isAuthenticated = false;
        next(); // Lanjut ke rate limiter meski token invalid
    }
}

// Rate limiter dengan kondisi khusus
const limiter = rateLimit({
    windowMs: 24 * 60 * 60 * 1000, // 24 jam
    limit: 1, // Default limit untuk user terautentikasi
    message: { 
        status: 429,
        message: "Terlalu banyak melakukan request dalam 24 jam terakhir" 
    },
    
    // Key generator untuk membedakan user
    keyGenerator: (req: Request) => {
        // Jika user sudah login, gunakan user ID sebagai key
        if ((req as any).isAuthenticated && (req as any).user?.id) {
            return `user_${(req as any).user.id}`;
        }
        // Jika belum login, gunakan IP address sebagai key
        return req.ip || req.socket.remoteAddress || "unknown";
    },
    
    // Skip rate limiting untuk user yang sudah login
    skip: (req: Request) => {
        return (req as any).isAuthenticated === true;
    },
    
    // Handler untuk rate limit exceeded
    handler: (req: Request, res: Response) => {
        res.status(429).json({
            status: 429,
            success: false,
            message: "Terlalu banyak melakukan request dalam 24 jam terakhir. Silakan login untuk akses yang lebih besar.",
            error: "TOO_MANY_REQUESTS",
            timestamp: new Date().toISOString()
        });
    },
    
    standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
    legacyHeaders: false, // Disable the `X-RateLimit-*` headers
});

// Middleware gabungan
const authRateLimit = [authenticate, limiter];

export { authenticate, limiter, authRateLimit };