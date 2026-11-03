import axios from "axios";
import { useState } from "react";
import { FaEye, FaEyeSlash } from "react-icons/fa";
import { toast } from "react-toastify";
import { backendUrl } from "../App";


const decodeJwtPayload = (token) => {
    try {
        const parts = String(token || "").split(".");
        if (parts.length < 2) return null;
        const base64Url = parts[1];
        const base64 = base64Url.replaceAll("-", "+").replaceAll("_", "/");
        const padLen = (4 - (base64.length % 4)) % 4;
        const padded = base64 + "=".repeat(padLen);
        const json = globalThis.atob ? globalThis.atob(padded) : null;
        if (!json) return null;
        return JSON.parse(json);
    } catch {
        return null;
    }
};

const normalizeProfile = (value) => {
    if (Array.isArray(value)) {
        return value[0] ?? null;
    }
    return value && typeof value === "object" ? value : null;
};

// eslint-disable-next-line react/prop-types
const Login = ({setToken}) => {
    const [mode, setMode] = useState("login"); // 'login' | 'forgot_password' | 'reset_password'
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // States for OTP / Password reset flow
    const [otp, setOtp] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const onSubmitHandler = async (e) => {
        try {
            e.preventDefault();
            if (isSubmitting) return;
            setIsSubmitting(true);

            const response = await axios.post(backendUrl + "/api/user/login", { email, password });
            const data = response?.data ?? {};
            const ok = data?.status === true || data?.success === true;
            const token = data?.token;

            if (!ok) {
                toast.error(data?.message || data?.error || "Login failed");
                return;
            }

            if (!token) {
                toast.error("Login succeeded but token missing");
                return;
            }

            // Backend JWT payload includes { role: <Role.position> }. Block non-admin logins here.
            const payload = decodeJwtPayload(token);
            const role = String(payload?.role ?? "").toLowerCase();
            if (role && !role.includes("admin")) {
                toast.error("Only admins can login to the admin panel");
                return;
            }

            const profile = normalizeProfile(data?.result ?? data?.user ?? null);
            if (profile && typeof profile === "object") {
                const safeProfile = { ...profile };
                delete safeProfile.password;
                localStorage.setItem("adminProfile", JSON.stringify(safeProfile));
            }

            setToken(token);
        }
        catch (error) {
            console.error(error);
            toast.error(
                error.response?.data?.message ||
                error.response?.data?.error ||
                error.message ||
                "Something went wrong!"
            );
        }
        finally {
            setIsSubmitting(false);
        }
    }

    const handleSendOTP = async (e) => {
        try {
            e.preventDefault();
            if (isSubmitting) return;
            setIsSubmitting(true);

            const response = await axios.post(backendUrl + "/api/user/sendOTP", { email });
            const data = response?.data ?? {};

            // Backend sendOTP returns status 200 on success
            if (response.status === 200) {
                toast.success(data?.message || "OTP sent successfully!");
                setMode("reset_password");
            } else {
                toast.error(data?.message || "Failed to send OTP");
            }
        } catch (error) {
            console.error(error);
            toast.error(
                error.response?.data?.message ||
                error.response?.data?.error ||
                error.message ||
                "Failed to send OTP"
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    const handleResetPassword = async (e) => {
        try {
            e.preventDefault();
            if (newPassword !== confirmPassword) {
                toast.error("Passwords do not match");
                return;
            }

            if (isSubmitting) return;
            setIsSubmitting(true);

            const response = await axios.put(backendUrl + "/api/user/changeUserPasswordWithOTP", {
                email,
                enteredOTP: otp,
                newPassword
            });
            const data = response?.data ?? {};

            if (data?.status === true || response.status === 200) {
                toast.success(data?.message || "Password changed successfully!");
                setMode("login");
                setPassword("");
                setNewPassword("");
                setConfirmPassword("");
                setOtp("");
            } else {
                toast.error(data?.message || "Failed to reset password");
            }
        } catch (error) {
            console.error(error);
            toast.error(
                error.response?.data?.message ||
                error.response?.data?.error ||
                error.message ||
                "Failed to reset password"
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <div className="min-h-screen flex items-center justify-center w-full px-4">
            <div className="bg-white shadow-md rounded-lg px-6 sm:px-8 py-6 w-full max-w-md">
                {mode === "login" && (
                    <>
                        <h1 className="text-2xl sm:text-3xl font-bold mb-4 text-center">Admin Panel</h1>
                        <form onSubmit={onSubmitHandler}>
                            <div className="mb-3">
                                <p className="text-sm font-medium text-gray-700 mb-2">Email Address</p>
                                <input onChange={(e) => setEmail(e.target.value)} value={email} className="rounded-md w-full px-3 py-2 border border-gray-300 outline-none" type="email" placeholder="your@gmail.com" required />
                            </div>
                            <div className="mb-3">
                                <div className="flex justify-between items-center mb-2">
                                    <p className="text-sm font-medium text-gray-700">Password</p>
                                    <button
                                        type="button"
                                        onClick={() => setMode("forgot_password")}
                                        className="text-xs text-blue-600 hover:underline cursor-pointer bg-transparent border-none p-0"
                                    >
                                        Forgot Password?
                                    </button>
                                </div>
                                <div className="relative">
                                    <input
                                        onChange={(e) => setPassword(e.target.value)}
                                        value={password}
                                        className="rounded-md w-full px-3 py-2 pr-10 border border-gray-300 outline-none"
                                        type={showPassword ? "text" : "password"}
                                        placeholder="Enter your password"
                                        required
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword((prev) => !prev)}
                                        className="absolute inset-y-0 right-0 px-3 text-gray-500 hover:text-gray-700"
                                        aria-label={showPassword ? "Hide password" : "Show password"}
                                    >
                                        {showPassword ? <FaEyeSlash /> : <FaEye />}
                                    </button>
                                </div>
                            </div>
                            <button
                                className="mt-2 w-full py-2 px-4 rounded-md text-white bg-black disabled:opacity-60 cursor-pointer"
                                type="submit"
                                disabled={isSubmitting}
                            >
                                {isSubmitting ? "Logging in..." : "Login"}
                            </button>
                        </form>
                    </>
                )}

                {mode === "forgot_password" && (
                    <>
                        <h1 className="text-2xl sm:text-3xl font-bold mb-2 text-center">Forgot Password</h1>
                        <p className="text-xs text-gray-500 mb-4 text-center">Enter your email address to receive a 6-digit OTP code.</p>
                        <form onSubmit={handleSendOTP}>
                            <div className="mb-4">
                                <p className="text-sm font-medium text-gray-700 mb-2">Email Address</p>
                                <input
                                    onChange={(e) => setEmail(e.target.value)}
                                    value={email}
                                    className="rounded-md w-full px-3 py-2 border border-gray-300 outline-none"
                                    type="email"
                                    placeholder="your@gmail.com"
                                    required
                                />
                            </div>
                            <button
                                className="w-full py-2 px-4 rounded-md text-white bg-black disabled:opacity-60 cursor-pointer"
                                type="submit"
                                disabled={isSubmitting}
                            >
                                {isSubmitting ? "Sending OTP..." : "Send OTP"}
                            </button>
                            <div className="mt-4 text-center">
                                <button
                                    type="button"
                                    onClick={() => setMode("login")}
                                    className="text-sm text-gray-600 hover:underline cursor-pointer bg-transparent border-none p-0"
                                >
                                    Back to Login
                                </button>
                            </div>
                        </form>
                    </>
                )}

                {mode === "reset_password" && (
                    <>
                        <h1 className="text-2xl sm:text-3xl font-bold mb-2 text-center">Reset Password</h1>
                        <p className="text-xs text-gray-500 mb-4 text-center">Enter the OTP code sent to your email and your new password.</p>
                        <form onSubmit={handleResetPassword}>
                            <div className="mb-3">
                                <p className="text-sm font-medium text-gray-700 mb-2">Email Address</p>
                                <input
                                    value={email}
                                    disabled
                                    className="rounded-md w-full px-3 py-2 border border-gray-200 bg-gray-50 text-gray-500 outline-none cursor-not-allowed"
                                    type="email"
                                />
                            </div>
                            <div className="mb-3">
                                <p className="text-sm font-medium text-gray-700 mb-2">OTP Code</p>
                                <input
                                    onChange={(e) => setOtp(e.target.value)}
                                    value={otp}
                                    className="rounded-md w-full px-3 py-2 border border-gray-300 outline-none"
                                    type="text"
                                    placeholder="Enter 6-digit OTP"
                                    required
                                    maxLength={6}
                                />
                            </div>
                            <div className="mb-3">
                                <p className="text-sm font-medium text-gray-700 mb-2">New Password</p>
                                <div className="relative">
                                    <input
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        value={newPassword}
                                        className="rounded-md w-full px-3 py-2 pr-10 border border-gray-300 outline-none"
                                        type={showNewPassword ? "text" : "password"}
                                        placeholder="Enter new password"
                                        required
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowNewPassword((prev) => !prev)}
                                        className="absolute inset-y-0 right-0 px-3 text-gray-500 hover:text-gray-700"
                                        aria-label={showNewPassword ? "Hide password" : "Show password"}
                                    >
                                        {showNewPassword ? <FaEyeSlash /> : <FaEye />}
                                    </button>
                                </div>
                            </div>
                            <div className="mb-4">
                                <p className="text-sm font-medium text-gray-700 mb-2">Confirm New Password</p>
                                <div className="relative">
                                    <input
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        value={confirmPassword}
                                        className="rounded-md w-full px-3 py-2 pr-10 border border-gray-300 outline-none"
                                        type={showConfirmPassword ? "text" : "password"}
                                        placeholder="Confirm new password"
                                        required
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                                        className="absolute inset-y-0 right-0 px-3 text-gray-500 hover:text-gray-700"
                                        aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                                    >
                                        {showConfirmPassword ? <FaEyeSlash /> : <FaEye />}
                                    </button>
                                </div>
                            </div>
                            <button
                                className="w-full py-2 px-4 rounded-md text-white bg-black disabled:opacity-60 cursor-pointer"
                                type="submit"
                                disabled={isSubmitting}
                            >
                                {isSubmitting ? "Resetting..." : "Reset Password"}
                            </button>
                            <div className="mt-4 flex justify-between text-xs sm:text-sm">
                                <button
                                    type="button"
                                    onClick={() => setMode("forgot_password")}
                                    className="text-gray-600 hover:underline cursor-pointer bg-transparent border-none p-0"
                                >
                                    Resend OTP
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMode("login")}
                                    className="text-gray-600 hover:underline cursor-pointer bg-transparent border-none p-0"
                                >
                                    Back to Login
                                </button>
                            </div>
                        </form>
                    </>
                )}
            </div>
        </div>
    )
}

export default Login