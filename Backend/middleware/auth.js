import dotenv from "dotenv";
import jwt from "jsonwebtoken";

dotenv.config();

const getAuthToken = (req) => {
	const authHeader = req.headers.authorization || req.headers.Authorization;

	if (authHeader?.startsWith("Bearer ")) {
		return authHeader.slice(7).trim();
	}

	return req.headers["x-access-token"] || req.headers.token || null;
};

const getRequestedId = (req) => {
	return req.params?.id ?? req.body?.id ?? req.body?.userId ?? req.query?.id ?? null;
};

const userAuth = (req, res, next) => {
	try {
		const token = getAuthToken(req);

		if (!token) {
			return res.status(401).json({
				status: false,
				message: "Access token required",
			});
		}

		const secret = process.env.SECRET;
		if (!secret) {
			return res.status(500).json({
				status: false,
				message: "JWT secret not configured on server",
			});
		}

		const decoded = jwt.verify(token, secret);
		const userId = decoded.UserId ?? decoded.userId ?? null;
		const adminId = decoded.AdminId ?? decoded.adminId ?? null;

		if (!userId && !adminId) {
			return res.status(403).json({
				status: false,
				message: "Invalid token payload",
			});
		}

		const requestedId = getRequestedId(req);
		const tokenId = userId ?? adminId;

		if (requestedId !== null && String(requestedId) !== String(tokenId)) {
			return res.status(403).json({
				status: false,
				message: "You are not allowed to access this resource",
			});
		}

		req.auth = {
			token,
			decoded,
			userId,
			adminId,
			role: decoded.role || null,
			type: userId ? "user" : "admin",
			id: tokenId,
		};

		req.userId = userId;
		req.adminId = adminId;

		return next();
	} catch (error) {
		return res.status(401).json({
			status: false,
			message: error.name === "TokenExpiredError" ? "Token expired" : "Invalid or expired token",
		});
	}
};

export default userAuth;