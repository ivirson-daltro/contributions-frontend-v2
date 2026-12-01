#!/bin/bash

# Script de Deploy Local para Hostinger
# Use este script para fazer deploy manualmente

set -e

# Cores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}=== Deploy para Hostinger ===${NC}\n"

# Verifica se arquivo .env.local existe (opcional)
if [ ! -f .env.local ]; then
    echo -e "${YELLOW}⚠️  Arquivo .env.local não encontrado${NC}"
    echo "Você pode criar um arquivo .env.local com suas credenciais:"
    echo ""
    echo "HOSTINGER_HOST=seu-dominio.com"
    echo "HOSTINGER_USERNAME=seu-usuario"
    echo "HOSTINGER_PASSWORD=sua-senha"
    echo "HOSTINGER_PORT=22"
    echo "HOSTINGER_REMOTE_PATH=/public_html/"
    echo ""
    read -p "Continuar mesmo assim? (s/n) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Ss]$ ]]; then
        exit 1
    fi
fi

# Carrega variáveis de .env.local se existir
if [ -f .env.local ]; then
    export $(cat .env.local | xargs)
fi

# Pede informações se não estiverem em .env.local
if [ -z "$HOSTINGER_HOST" ]; then
    read -p "🔧 Host do Hostinger (ex: seu-dominio.com): " HOSTINGER_HOST
fi

if [ -z "$HOSTINGER_USERNAME" ]; then
    read -p "🔐 Username FTP/SSH: " HOSTINGER_USERNAME
fi

if [ -z "$HOSTINGER_PORT" ]; then
    read -p "🔌 Port (22 para SSH, 21 para FTP) [22]: " HOSTINGER_PORT
    HOSTINGER_PORT=${HOSTINGER_PORT:-22}
fi

if [ -z "$HOSTINGER_REMOTE_PATH" ]; then
    read -p "📁 Caminho remoto (ex: /public_html/) [/public_html/]: " HOSTINGER_REMOTE_PATH
    HOSTINGER_REMOTE_PATH=${HOSTINGER_REMOTE_PATH:-/public_html/}
fi

if [ -z "$HOSTINGER_PASSWORD" ]; then
    read -sp "🔑 Password: " HOSTINGER_PASSWORD
    echo
fi

# Step 1: Instala dependências
echo -e "\n${YELLOW}1️⃣  Instalando dependências...${NC}"
npm ci

# Step 2: Build de produção
echo -e "\n${YELLOW}2️⃣  Fazendo build de produção...${NC}"
npm run build -- --configuration production

if [ ! -d "dist/@ibg/app" ]; then
    echo -e "${RED}❌ Erro: Pasta dist/@ibg/app não encontrada após build${NC}"
    exit 1
fi

# Step 3: Deploy via SFTP
echo -e "\n${YELLOW}3️⃣  Fazendo deploy para Hostinger via SFTP...${NC}"

# Cria arquivo temporário com comandos SFTP
SFTP_COMMANDS=$(mktemp)
cat > "$SFTP_COMMANDS" << EOF
cd $HOSTINGER_REMOTE_PATH
rm -rf *
lcd dist/@ibg/app/
mput *
mput -r *
quit
EOF

# Executa SFTP com retry
MAX_RETRIES=3
RETRY_COUNT=0

while [ $RETRY_COUNT -lt $MAX_RETRIES ]; do
    if echo "$HOSTINGER_PASSWORD" | sftp -o ConnectTimeout=10 -o StrictHostKeyChecking=no -b "$SFTP_COMMANDS" "$HOSTINGER_USERNAME@$HOSTINGER_HOST" -P "$HOSTINGER_PORT"; then
        echo -e "${GREEN}✅ SFTP conectado e arquivos enviados com sucesso${NC}"
        break
    else
        RETRY_COUNT=$((RETRY_COUNT + 1))
        if [ $RETRY_COUNT -lt $MAX_RETRIES ]; then
            echo -e "${YELLOW}⚠️  Tentativa $RETRY_COUNT/$MAX_RETRIES falhou. Tentando novamente...${NC}"
            sleep 2
        else
            echo -e "${RED}❌ Erro: Falha ao conectar ao Hostinger após $MAX_RETRIES tentativas${NC}"
            rm -f "$SFTP_COMMANDS"
            exit 1
        fi
    fi
done

# Step 4: Deploy do .htaccess
echo -e "\n${YELLOW}4️⃣  Enviando arquivo .htaccess...${NC}"

HTACCESS_COMMANDS=$(mktemp)
cat > "$HTACCESS_COMMANDS" << EOF
cd $HOSTINGER_REMOTE_PATH
lcd ./
put .htaccess
quit
EOF

echo "$HOSTINGER_PASSWORD" | sftp -o ConnectTimeout=10 -o StrictHostKeyChecking=no -b "$HTACCESS_COMMANDS" "$HOSTINGER_USERNAME@$HOSTINGER_HOST" -P "$HOSTINGER_PORT"

# Limpeza
rm -f "$SFTP_COMMANDS" "$HTACCESS_COMMANDS"

echo -e "\n${GREEN}✅ Deploy concluído com sucesso!${NC}"
echo -e "${GREEN}🌐 Seu site deve estar disponível em: https://$HOSTINGER_HOST${NC}"
echo -e "${YELLOW}💡 Dica: Aguarde alguns minutos para a propagação DNS se acabou de configurar o domínio${NC}"
