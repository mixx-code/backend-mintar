import { Request, Response } from "express";
import { hashPassword } from "../../utils/bcrypt";
import { signToken } from "../../utils/jwt";
import { prisma } from "../../prisma/client";

export const register = async (req: Request, res: Response) => {
  console.log("REGISTER BODY:", req.body);
  const { email, name, password } = req.body;

  try {
    // Cek apakah email sudah terdaftar
    const existingUser = await prisma.user.findUnique({
      where: { email }
    });

    if (existingUser) {
      return res.status(400).json({
        code: 400,
        status: "error",
        message: "Email sudah digunakan. Silakan gunakan email lain.",
        data: null
      });
    }

    const passwordHash = await hashPassword(password);

    const createUser = await prisma.user.create({
      data: {
        email,
        name,
        password: passwordHash
      },
    });

    const token = signToken({
      id: createUser.id,
      email: createUser.email,
    });

    return res.status(201).json({
      code: 201,
      status: "success",
      message: "Registrasi berhasil. Akun berhasil dibuat.",
      data: {
        user_id: createUser.id,
        email: createUser.email,
        name: createUser.name
      },
      token: token,
    });
    
  } catch (error) {
    console.error("Registration error:", error);
    
    // Handle other potential errors
    return res.status(500).json({
      code: 500,
      status: "error",
      message: "Terjadi kesalahan pada server. Silakan coba lagi.",
      data: null
    });
  }
};