const { 
    Client, 
    GatewayIntentBits, 
    Partials, 
    REST, 
    Routes, 
    SlashCommandBuilder, 
    PermissionsBitField, 
    ModalBuilder, 
    TextInputBuilder, 
    TextInputStyle, 
    ActionRowBuilder, 
    EmbedBuilder 
} = require('discord.js');
require('dotenv').config();

const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
    partials: [Partials.Channel]
});

// Slash command registration
const commands = [
    new SlashCommandBuilder()
        .setName('a')
        .setDescription('Create an announcement')
].map(cmd => cmd.toJSON());

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

(async () => {
    try {
        console.log('Registering commands...');
        await rest.put(
            Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
            { body: commands }
        );
        console.log('Commands registered successfully!');
    } catch (error) {
        console.error(error);
    }
})();

// Function to send DMs with progress to admin DM
async function sendDMsWithCount(embed, members, adminUser) {
    const nonBotMembers = members.filter(m => !m.user.bot);
    const total = nonBotMembers.size;
    let count = 0;

    // Send progress message to admin DM
    let progressMessage;
    try {
        progressMessage = await adminUser.send(`Sending announcement: 0/${total} members`);
    } catch (err) {
        console.error("Failed to send progress message to admin DM:", err);
        return;
    }

    for (const member of nonBotMembers.values()) {
        try {
            await member.send({ embeds: [embed] });
        } catch (err) {
            console.log(`Could not DM ${member.user.tag}, skipping...`);
        }
        count++;

        // Update progress in admin DM
        try {
            await progressMessage.edit(`Sending announcement: ${count}/${total} members`);
        } catch (err) {
            console.log("Failed to update progress message in admin DM, continuing...");
        }

        await new Promise(resolve => setTimeout(resolve, 500)); // 0.5s delay
    }

    // Final message
    try {
        await progressMessage.edit(`Announcement sent to ${count}/${total} members!`);
    } catch (err) {
        console.log("Failed to edit final progress message in admin DM");
    }
}

// Bot ready
client.once('ready', () => {
    console.log(`Logged in as ${client.user.tag}`);
});

// Interaction handling
client.on('interactionCreate', async interaction => {
    if (interaction.isChatInputCommand() && interaction.commandName === 'a') {
        // Only admins
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
            return interaction.reply({ content: 'Only admins can use this command.', ephemeral: true });
        }

        // Create modal
        const modal = new ModalBuilder()
            .setCustomId('announcementModal')
            .setTitle('Create Announcement');

        const titleInput = new TextInputBuilder()
            .setCustomId('titleInput')
            .setLabel('Title')
            .setStyle(TextInputStyle.Short)
            .setRequired(true);

        const descInput = new TextInputBuilder()
            .setCustomId('descInput')
            .setLabel('Description')
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true);

        const imageInput = new TextInputBuilder()
            .setCustomId('imageInput')
            .setLabel('Image URL')
            .setStyle(TextInputStyle.Short)
            .setRequired(true);

        modal.addComponents(
            new ActionRowBuilder().addComponents(titleInput),
            new ActionRowBuilder().addComponents(descInput),
            new ActionRowBuilder().addComponents(imageInput)
        );

        await interaction.showModal(modal);
    }

    // Modal submission
    if (interaction.isModalSubmit() && interaction.customId === 'announcementModal') {
        const title = interaction.fields.getTextInputValue('titleInput');
        const description = interaction.fields.getTextInputValue('descInput');
        const image = interaction.fields.getTextInputValue('imageInput');

        const embed = new EmbedBuilder()
            .setTitle(title)
            .setDescription(description)
            .setImage(image)
            .setColor('Green');

        // Reply ephemeral to confirm modal submission
        await interaction.reply({ content: 'Preparing to send announcement...', ephemeral: true });

        let members;
        try {
            members = await interaction.guild.members.fetch();
        } catch (err) {
            console.error("Failed to fetch members:", err);
            return interaction.followUp({ content: 'Failed to fetch members.', ephemeral: true });
        }

        // Send progress and announcement to admin DM
        const adminUser = interaction.user; // the admin who ran the command
        await sendDMsWithCount(embed, members, adminUser);
    }
});

client.login(process.env.DISCORD_TOKEN);
