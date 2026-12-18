#!/usr/bin/env bash
# Provisions Azure App Service (Linux, .NET 10) + Azure SQL Database (Production mode)
# and an Entra ID OIDC app registration for GitHub Actions (no publish-profile secrets).
#
# Usage:
#   az login
#   GITHUB_REPO="your-user/loopcraft" \
#   APP_NAME="loopcraft-web-unique123" \
#   SQL_SERVER="loopcraft-sql-unique123" \
#   ./infra/provision-azure.sh

set -euo pipefail

# ---- Required inputs ----
GITHUB_REPO="${GITHUB_REPO:?Set GITHUB_REPO (e.g. your-username/loopcraft)}"
APP_NAME="${APP_NAME:?Set a globally unique APP_NAME (becomes https://<APP_NAME>.azurewebsites.net)}"
SQL_SERVER="${SQL_SERVER:?Set a globally unique SQL_SERVER (lowercase letters, digits, hyphens)}"

# ---- Optional defaults ----
LOCATION="${LOCATION:-westeurope}"
RESOURCE_GROUP="${RESOURCE_GROUP:-rg-loopcraft-prod}"
PLAN_NAME="${PLAN_NAME:-plan-loopcraft-prod}"
PLAN_SKU="${PLAN_SKU:-B1}"                  # Linux Basic B1 (change to P0v3 for higher prod load)
SQL_DB="${SQL_DB:-LoopcraftDb}"
SQL_ADMIN_USER="${SQL_ADMIN_USER:-loopcraftadmin}"
SQL_EDITION="${SQL_EDITION:-Basic}"         # Basic (low-cost) or GeneralPurpose (Serverless/Provisioned)
SQL_OBJECTIVE="${SQL_OBJECTIVE:-Basic}"
OIDC_APP_NAME="${OIDC_APP_NAME:-github-loopcraft-deploy}"

if ! command -v az >/dev/null 2>&1; then
  echo "Error: Azure CLI (az) is not installed. See https://learn.microsoft.com/cli/azure/install-azure-cli" >&2
  exit 1
fi

SUBSCRIPTION_ID="$(az account show --query id -o tsv)"
TENANT_ID="$(az account show --query tenantId -o tsv)"
echo "Using subscription: $SUBSCRIPTION_ID (tenant: $TENANT_ID)"

if [ -z "${SQL_ADMIN_PASSWORD:-}" ]; then
  read -r -s -p "Enter strong Azure SQL admin password (12+ chars, upper/lower/digit/symbol; avoid ; \" '): " SQL_ADMIN_PASSWORD
  echo ""
fi

if [ "${#SQL_ADMIN_PASSWORD}" -lt 8 ]; then
  echo "Error: SQL password must be at least 8 characters." >&2
  exit 1
fi

echo "==> 1/7 Creating resource group: $RESOURCE_GROUP ($LOCATION)"
az group create --name "$RESOURCE_GROUP" --location "$LOCATION" --output none

echo "==> 2/7 Creating Linux App Service plan: $PLAN_NAME ($PLAN_SKU)"
az appservice plan create \
  --name "$PLAN_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --location "$LOCATION" \
  --sku "$PLAN_SKU" \
  --is-linux \
  --output none

echo "==> 3/7 Creating Web App (.NET 10 LTS): $APP_NAME"
az webapp create \
  --name "$APP_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --plan "$PLAN_NAME" \
  --runtime "DOTNETCORE:10.0" \
  --output none

az webapp update \
  --name "$APP_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --https-only true \
  --output none

ALWAYS_ON="true"
if [ "$PLAN_SKU" = "F1" ] || [ "$PLAN_SKU" = "D1" ]; then
  ALWAYS_ON="false"
fi

az webapp config set \
  --name "$APP_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --min-tls-version 1.2 \
  --ftps-state Disabled \
  --always-on "$ALWAYS_ON" \
  --generic-configurations '{"healthCheckPath":"/health"}' \
  --output none

echo "==> 4/7 Creating Azure SQL Server & Database: $SQL_SERVER / $SQL_DB"
az sql server create \
  --name "$SQL_SERVER" \
  --resource-group "$RESOURCE_GROUP" \
  --location "$LOCATION" \
  --admin-user "$SQL_ADMIN_USER" \
  --admin-password "$SQL_ADMIN_PASSWORD" \
  --minimal-tls-version 1.2 \
  --output none

# Allow Azure services (including App Service) to reach the Azure SQL server
az sql server firewall-rule create \
  --name AllowAzureServices \
  --resource-group "$RESOURCE_GROUP" \
  --server "$SQL_SERVER" \
  --start-ip-address 0.0.0.0 \
  --end-ip-address 0.0.0.0 \
  --output none

az sql db create \
  --resource-group "$RESOURCE_GROUP" \
  --server "$SQL_SERVER" \
  --name "$SQL_DB" \
  --edition "$SQL_EDITION" \
  --service-objective "$SQL_OBJECTIVE" \
  --backup-storage-redundancy Local \
  --output none

echo "==> 5/7 Configuring Production App Settings & SQL connection string"
az webapp config appsettings set \
  --name "$APP_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --settings \
    ASPNETCORE_ENVIRONMENT=Production \
    Database__Provider=SqlServer \
    Database__AutoCreateSchema=false \
    Database__SeedDemoData=false \
    Marketplace__EnableDemoCheckout=false \
    Marketplace__PlatformFeeRate=0.12 \
    Security__AllowIframePreview=false \
    Security__AllowCrossSiteAuthCookie=false \
    AllowedHosts="${APP_NAME}.azurewebsites.net" \
  --output none

CONN_STR="Server=tcp:${SQL_SERVER}.database.windows.net,1433;Initial Catalog=${SQL_DB};Persist Security Info=False;User ID=${SQL_ADMIN_USER};Password=${SQL_ADMIN_PASSWORD};MultipleActiveResultSets=True;Encrypt=True;TrustServerCertificate=False;Connection Timeout=30;"

az webapp config connection-string set \
  --name "$APP_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --connection-string-type SQLAzure \
  --settings DefaultConnection="$CONN_STR" \
  --output none

echo "==> 6/7 Creating Entra ID OIDC app registration for GitHub Actions"
EXISTING_APP_ID="$(az ad app list --display-name "$OIDC_APP_NAME" --query '[0].appId' -o tsv)"
if [ -n "$EXISTING_APP_ID" ]; then
  CLIENT_ID="$EXISTING_APP_ID"
else
  CLIENT_ID="$(az ad app create --display-name "$OIDC_APP_NAME" --query appId -o tsv)"
fi

if ! az ad sp show --id "$CLIENT_ID" >/dev/null 2>&1; then
  az ad sp create --id "$CLIENT_ID" --output none
  sleep 10
fi

# Matches `environment: production` in .github/workflows/deploy-azure.yml
FED_SUBJECT="repo:${GITHUB_REPO}:environment:production"
if ! az ad app federated-credential list --id "$CLIENT_ID" --query "[?subject=='$FED_SUBJECT']" -o tsv | grep -q .; then
  az ad app federated-credential create \
    --id "$CLIENT_ID" \
    --parameters "{
      \"name\": \"github-production-env\",
      \"issuer\": \"https://token.actions.githubusercontent.com\",
      \"subject\": \"${FED_SUBJECT}\",
      \"description\": \"GitHub Actions production deployment for ${GITHUB_REPO}\",
      \"audiences\": [\"api://AzureADTokenExchange\"]
    }" \
    --output none
fi

echo "==> 7/7 Assigning least-privilege RBAC roles"
WEBAPP_ID="/subscriptions/${SUBSCRIPTION_ID}/resourceGroups/${RESOURCE_GROUP}/providers/Microsoft.Web/sites/${APP_NAME}"
SQL_ID="/subscriptions/${SUBSCRIPTION_ID}/resourceGroups/${RESOURCE_GROUP}/providers/Microsoft.Sql/servers/${SQL_SERVER}"

az role assignment create --assignee "$CLIENT_ID" --role "Website Contributor" --scope "$WEBAPP_ID" --output none
az role assignment create --assignee "$CLIENT_ID" --role "SQL Security Manager" --scope "$SQL_ID" --output none

echo ""
echo "=================================================================="
echo "Azure provisioning complete!"
echo "=================================================================="
echo "App URL: https://${APP_NAME}.azurewebsites.net"
echo ""
echo "1. In GitHub -> Settings -> Environments, create an environment named: production"
echo "2. In GitHub -> Settings -> Secrets and variables -> Actions -> Variables (Repository),"
echo "   add these 4 variables:"
echo "     AZURE_WEBAPP_NAME     = ${APP_NAME}"
echo "     AZURE_CLIENT_ID       = ${CLIENT_ID}"
echo "     AZURE_TENANT_ID       = ${TENANT_ID}"
echo "     AZURE_SUBSCRIPTION_ID = ${SUBSCRIPTION_ID}"
echo ""
echo "3. To run EF Core SQL migrations automatically on deploy, add this Repository (or"
echo "   'production' environment) Secret (using the password you entered above):"
echo "     AZURE_SQL_CONNECTION_STRING"
echo "   Template:"
echo "     Server=tcp:${SQL_SERVER}.database.windows.net,1433;Initial Catalog=${SQL_DB};User ID=${SQL_ADMIN_USER};Password=<YOUR_PASSWORD>;Encrypt=True;TrustServerCertificate=False;Connection Timeout=30;"
echo "=================================================================="
