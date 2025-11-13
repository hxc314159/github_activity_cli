192.168.80.1


sudo nano /etc/wsl.conf
[boot]
systemd=true


sudo nano /etc/resolv.conf




vim  prisma/schema.prisma
// This is your Prisma schema file,
// learn more about it in the docs: https://pris.ly/d/prisma-schema

// Looking for ways to speed up your queries, or scale easily with your serverless or edge functions?
// Try Prisma Accelerate: https://pris.ly/cli/accelerate-init

generator client {
    provider = "prisma-client"
    output   = "../generated/prisma"
  }
  
  datasource db {
    provider = "postgresql"
    url      = env("DATABASE_URL")
  }

一吔八一

export https_proxy="socks5://192.168.80.0:10808"